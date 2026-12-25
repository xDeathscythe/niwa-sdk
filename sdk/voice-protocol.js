/* The two voice providers behind one interface: OpenAI Live and Fish Realtime. No DOM and no network, so the same file runs
   in the chat (WordPress, and every browser call over Fish) and in the server that holds the provider's socket.
   Copied unchanged to: Shopify widget/src/js/modules, WordPress assets/js/modules, SDK client/.

   A line is made with send(event), which writes to the provider, and `on`, what the call hears:
     delta(role, text)  words still being spoken          turn(role, text)   a finished turn
     tool(id, name, args)  the model asks for a tool       audio(base64)      24 kHz PCM, sockets only
     quiet()  drop audio not played yet                    seconds(n)         what the provider has billed so far
     open()  audio may flow                                closed(reason)     the provider ended the session
     problem(code)  a refused command; the call goes on
   and offers receive(event), result(id, output), say(text), note(text), typed(text), close(). */
/* global globalThis */
globalThis.NiwaVoiceProtocol = (() => {
  'use strict';
  const PAUSE_MS = 1500;
  const encoder = new TextEncoder();

  /* One append takes 500 tokens; 1200 UTF-8 bytes stay below that in every script. */
  function pieces(text, max = 1200) {
    const list = [];
    let part = '', size = 0;
    for (const char of text) {
      const bytes = encoder.encode(char).length;
      if (size + bytes > max) { list.push(part); part = ''; size = 0; }
      part += char; size += bytes;
    }
    if (part) list.push(part);
    return list;
  }

  function parse(json) {
    try { const value = JSON.parse(json || '{}'); return value && typeof value === 'object' ? value : {}; } catch { return {}; }
  }

  /* Live sends words without marking the end of a turn: a pause ends it, or the backend starting on it. */
  function captions(on) {
    const open = {};
    function finish(role) {
      const turn = open[role];
      if (!turn) return;
      clearTimeout(turn.timer); delete open[role];
      if (turn.text.trim()) on.turn(role, turn.text.trim());
    }
    return {
      finish,
      add(role, text) {
        if (typeof text !== 'string' || !text) return;
        const turn = open[role] || (open[role] = { text: '' });
        turn.text += text;
        clearTimeout(turn.timer);
        turn.timer = setTimeout(() => finish(role), PAUSE_MS);
        on.delta(role, text);
      },
    };
  }

  /* OpenAI Live with Responses delegation: the same events on the data channel, the sideband and the primary socket. */
  function live(send, on) {
    const words = captions(on), waiting = new Set(), running = new Set();
    let recent = [], answered = false;
    // One response.create after the backend has stopped and every function it asked for has its result.
    function proceed() {
      if (!answered || waiting.size || running.size) return;
      answered = false;
      send({ type: 'response.create' });
    }
    function backend(event) {
      const item = event.item, id = event.response?.id;
      if (event.type === 'response.created' && id) running.add(id);
      if (event.type === 'response.output_item.done' && item?.type === 'function_call' && item.call_id) {
        waiting.add(item.call_id);
        on.tool(item.call_id, item.name, parse(item.arguments));
      }
      if (['response.completed', 'response.failed', 'response.incomplete', 'response.cancelled'].includes(event.type) && id) { running.delete(id); proceed(); }
    }
    const append = (kind, text) => { for (const content of pieces(text)) send({ type: 'session.' + kind + '.append', delegation_id: null, content }); };
    return {
      receive(event) {
        // A sideband that attaches again repeats the last three seconds.
        if (event.event_id) {
          if (recent.includes(event.event_id)) return;
          recent = [...recent.slice(-499), event.event_id];
        }
        switch (event.type) {
          case 'session.started': on.open(); break;
          case 'session.input_transcript.delta': words.add('user', event.delta); break;
          case 'session.output_transcript.delta': words.add('assistant', event.delta); break;
          case 'session.output_audio.delta': on.audio(event.delta); break;
          case 'session.delegation.created': words.finish('user'); break;
          case 'response.event': if (event.event) backend(event.event); break;
          case 'session.usage.updated': on.seconds(event.usage?.seconds); break;
          case 'session.closed':
            words.finish('user'); words.finish('assistant');
            if (event.usage) on.seconds(event.usage.seconds);
            on.closed(event.reason || '');
            break;
          case 'error': on.problem(event.error?.code || 'error'); break;
        }
      },
      result(id, output) {
        if (!waiting.delete(id)) return;
        send({ type: 'response.item.create', item: { type: 'function_call_output', call_id: id, output } });
        answered = true;
        proceed();
      },
      say(text) { append('commentary', text); },
      note(text) { append('thinking', text); },
      // The backend gets the exact words, the voice is asked to answer them.
      typed(text) {
        send({ type: 'response.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] } });
        append('thinking', 'The caller typed ' + JSON.stringify(text) + '. Reply aloud now.');
      },
      close() { words.finish('user'); words.finish('assistant'); send({ type: 'session.close' }); },
    };
  }

  /* Fish Realtime: one model hears, speaks and calls the tools itself. `setup` is { session, greeting } from the server. */
  function fish(send, on, setup) {
    const unheard = new Set();   // turns whose transcript is still on its way
    let calls = [], timer, busy = false, again = false, configured = false;
    function speak() { if (busy) again = true; else send({ type: 'response.create' }); }
    // The transcript can arrive after the tool call that follows from it; an owner's change needs the words first.
    function release() {
      clearTimeout(timer);
      const ready = calls; calls = [];
      for (const call of ready) on.tool(...call);
    }
    function heard(id) { unheard.delete(id); if (!unheard.size) release(); }
    const message = (role, text) => send({ type: 'conversation.item.create', item: { type: 'message', role, content: [{ type: 'input_text', text }] } });
    return {
      receive(event) {
        switch (event.type) {
          case 'session.created': send({ type: 'session.update', session: setup.session }); break;
          case 'session.updated':
            if (configured) break;
            configured = true;
            on.open();
            if (setup.greeting) send({ type: 'response.create', response: { instructions: setup.greeting } });
            break;
          case 'input_audio_buffer.speech_started': on.quiet(); break;
          case 'input_audio_buffer.committed': if (event.item_id) unheard.add(event.item_id); break;
          case 'conversation.item.input_audio_transcription.completed':
            if (event.transcript?.trim()) on.turn('user', event.transcript.trim());
            heard(event.item_id);
            break;
          case 'conversation.item.input_audio_transcription.failed': heard(event.item_id); break;
          case 'response.created': busy = true; break;
          case 'response.done':
            busy = false;
            if (again) { again = false; speak(); }
            break;
          case 'response.output_audio.delta': on.audio(event.delta); break;
          case 'response.output_audio_transcript.delta': if (event.delta) on.delta('assistant', event.delta); break;
          case 'response.output_audio_transcript.done': if (event.transcript?.trim()) on.turn('assistant', event.transcript.trim()); break;
          case 'response.function_call_arguments.done':
            calls.push([event.call_id, event.name, parse(event.arguments)]);
            clearTimeout(timer);
            if (unheard.size) timer = setTimeout(release, 4000); else release();
            break;
          case 'error': on.problem(event.error?.code || 'error'); break;
        }
      },
      result(id, output) { send({ type: 'conversation.item.create', item: { type: 'function_call_output', call_id: id, output } }); },
      say(text) { message('system', text); speak(); },
      note(text) { message('system', text); },
      typed(text) { message('user', text); speak(); },
      close() { clearTimeout(timer); calls = []; },
    };
  }

  return { live, fish, pieces };
})();
