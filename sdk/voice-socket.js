/* A Fish Realtime call in the browser: the microphone as PCM to the provider's socket, its speech back to the speakers.
   The one-time token is all the browser gets; what was said and which tool was asked for goes to our server as reports.
   Copied unchanged to: Shopify widget/src/js/modules, WordPress assets/js/modules, SDK client/.
     const line = NiwaVoiceSocket({ stream, setup, report, connected, ended });   line.command(c); line.close();
   setup: { url, token, session, greeting } from the server; ended(code) is the socket's close code. */
/* global globalThis */
globalThis.NiwaVoiceSocket = (() => {
  'use strict';
  /* Runs in the audio thread: 20 ms of 16-bit sound at a time, silence included, because the model listens all the time. */
  function microphone() {
    class Microphone extends AudioWorkletProcessor {
      constructor() { super(); this.frame = new Int16Array(Math.round(globalThis.sampleRate / 50)); this.at = 0; }
      process(inputs) {
        const input = inputs[0][0], length = input ? input.length : 128;
        for (let i = 0; i < length; i++) {
          const value = input ? Math.max(-1, Math.min(1, input[i])) : 0;
          this.frame[this.at++] = value * 32767;
          if (this.at === this.frame.length) { this.port.postMessage(this.frame.slice()); this.at = 0; }
        }
        return true;
      }
    }
    registerProcessor('niwa-microphone', Microphone);
  }
  const base64 = bytes => btoa(String.fromCharCode(...bytes));

  return function open({ stream, setup, report, connected, ended }) {
    let context = new AudioContext(), socket, node, line, ready = false, closed = false, next = 0;
    if (context.sampleRate > 48000) { void context.close(); context = new AudioContext({ sampleRate: 48000 }); }
    const playing = new Set();
    const send = event => { if (socket.readyState === 1) socket.send(JSON.stringify(event)); };
    function quiet() { for (const source of playing) { source.onended = null; source.stop(); } playing.clear(); next = 0; }
    function play(sound) {
      const raw = atob(sound), samples = new Float32Array(raw.length >> 1);
      if (!samples.length || closed) return;
      for (let i = 0; i < samples.length; i++) samples[i] = ((raw.charCodeAt(i * 2) | raw.charCodeAt(i * 2 + 1) << 8) << 16 >> 16) / 32768;
      const buffer = context.createBuffer(1, samples.length, 24000), source = context.createBufferSource();
      buffer.copyToChannel(samples, 0);
      source.buffer = buffer; source.connect(context.destination);
      // A piece that comes in time follows the last one; after a pause 60 ms are kept for the next late one.
      next = Math.max(next, context.currentTime + (next > context.currentTime ? 0 : 0.06));
      source.start(next); next += buffer.duration;
      playing.add(source); source.onended = () => playing.delete(source);
    }
    function close() {
      if (closed) return;
      closed = true;
      line?.close(); quiet();
      if (node) { node.port.onmessage = null; node.disconnect(); }
      if (socket) { socket.onclose = null; socket.close(); }
      void context.close();
    }
    const fail = code => { if (closed) return; report({ type: 'closed', reason: String(code) }); close(); ended(code); };
    async function start() {
      const url = URL.createObjectURL(new Blob(['(' + microphone + ')()'], { type: 'text/javascript' }));
      try { await context.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
      await context.resume();
      if (closed) return;
      // The model takes the browser's own rate, so nothing is resampled here.
      const session = { ...setup.session, audio: { ...setup.session.audio, input: { ...setup.session.audio.input, format: { type: 'audio/pcm', rate: context.sampleRate } } } };
      socket = new WebSocket(setup.url, ['bearer', setup.token]);
      line = globalThis.NiwaVoiceProtocol.fish(send, {
        delta: (role, text) => report({ type: 'delta', role, text }), turn: (role, text) => report({ type: 'turn', role, text }),
        tool: (id, name, args) => report({ type: 'tool', id, name, args }), problem: code => report({ type: 'problem', code }),
        audio: play, quiet, seconds() {}, closed() {},
        open() { ready = true; report({ type: 'open' }); connected(); },
      }, { session, greeting: setup.greeting });
      socket.onmessage = ({ data }) => { let event; try { event = JSON.parse(data); } catch { return; } line.receive(event); };
      socket.onclose = event => fail(event.code);
      node = new AudioWorkletNode(context, 'niwa-microphone', { channelCount: 1, channelCountMode: 'explicit' });
      node.port.onmessage = ({ data }) => { if (ready) send({ type: 'input_audio_buffer.append', audio: base64(new Uint8Array(data.buffer)) }); };
      context.createMediaStreamSource(stream).connect(node).connect(context.destination);
    }
    start().catch(() => fail(0));
    return {
      close,
      /* What our server wants said or answered: { do, id, text }. */
      command({ do: act, id, text }) {
        if (closed || !line) return;
        if (act === 'result') line.result(id, text);
        else if (act === 'say') line.say(text);
        else if (act === 'note') line.note(text);
        else if (act === 'typed') line.typed(text);
      },
    };
  };
})();
