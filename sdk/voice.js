import {languagePicker} from './voice-language.js'
import {createVoicePeer} from './voice-peer.js'
import {createVoiceSocket} from './voice-fish.js'
import {createVoiceAudio} from './voice-audio.js'

const microphone = '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/>'
const phone = '<path d="M22 16.9v3a2 2 0 0 1-2.2 2A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L8 10a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.7 2z"/>'

function control(shape) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'voice-button'
  button.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + shape + '</svg>'
  return button
}

function name(button,label) {
  button.title = label
  button.setAttribute('aria-label',label)
}

const elapsed = seconds => [Math.floor(seconds/60),seconds%60].map(n => String(n).padStart(2,'0')).join(':')

export function voiceControls({api,el,panel,input,labels,locale,selected,clientState,receive,pollStaff}) {
  const call = control(phone)
  const dictate = control(microphone)
  const bar = el('div','','voice')
  const status = el('span')
  status.role = 'status'
  const message = el('p')
  message.id = 'voice-permission'
  const language=el('select')
  const actions = el('div','','row')
  const agree = el('button','','primary')
  const decline = el('button')
  agree.setAttribute('aria-describedby',message.id)
  decline.setAttribute('aria-describedby',message.id)
  const clock = el('span','','voice-clock')
  clock.role = 'timer'
  const meter = el('meter')
  meter.setAttribute('aria-hidden','true')
  const mute = control(microphone)
  const end = control(phone)
  end.classList.add('voice-end')
  bar.append(status,message,actions)
  call.hidden = dictate.hidden = bar.hidden = true
  let current, config, staff = false

  function available() {
    return config?.enabled === true && (config.local === true || config.realtime === true || config.fish === true) && !staff
  }
  function entries() {
    call.hidden = !!current || !available()
    dictate.hidden = call.hidden || !config?.local
  }
  function finish(note = '') {
    const session = current
    current = undefined
    if (session) {
      clearInterval(session.timer)
      clearInterval(session.heartbeat)
      clearTimeout(session.deadline)
      session.abort.abort()
      session.audio?.stop()
      if (session.id) void api.voiceEnd(session.id).catch(() => {})
    }
    bar.hidden = !note
    status.textContent = note
    language.remove()
    message.hidden = actions.hidden = true
    entries()
  }
  function valid(session) {
    if (current !== session) return false
    if (document.hidden || panel.hidden || !panel.isConnected || !available()) {
      finish()
      return false
    }
    if (Date.now() >= session.until) {
      finish(labels().voiceEnded)
      return false
    }
    return true
  }
  function stage(session,label) {
    if (!valid(session)) return
    session.stage = label
    status.textContent = session.muted ? labels().voiceMuted : label
  }
  async function utterance(session,pcm) {
    if (!valid(session) || session.muted || session.processing || !session.id) return
    session.processing = true
    const t = labels()
    const page = session.page ?? selected()
    const revision = session.revision
    stage(session,t.voiceProcessing)
    try {
      if (session.mode === 'call') pollStaff()
      const client=session.mode==='call'?await clientState(page):undefined
      if (!valid(session)) return
      const result = await api.voiceTurn({callId:session.id,pcm,productId:page.productId,client,signal:session.abort.signal})
      if (!valid(session)) return
      const words = result.text?.trim()
      if (session.mode === 'dictate') {
        if (!words) return
        const draft = (input.value ? input.value + ' ' : '') + words
        if (draft.length > input.maxLength) return finish(t.voiceDraftFull)
        input.value = draft
        finish()
        input.focus()
        input.setSelectionRange(draft.length,draft.length)
        return
      }
      if (words || result.human || result.leadForm || result.actions?.length) await receive(result,()=>valid(session))
      if (!valid(session)) return
      if (result.human || result.leadForm) return finish()
      if (words && result.reply && !session.muted && revision === session.revision) {
        stage(session,t.voiceSpeaking)
        await session.audio.play(result.audio || '',result.reply,result.language)
      }
    } catch {
      if (current === session) finish(t.voiceFailed)
    } finally {
      session.processing = false
      if (current === session) stage(session,t.voiceListening)
    }
  }

  function offer(mode) {
    if (current || !available() || panel.hidden || panel.hasAttribute('aria-busy')) return
    const t = labels()
    current = {mode,realtime:mode==='call' && (config.realtime===true || config.fish===true),fish:config.fish===true,abort:new AbortController(),revision:0,muted:false}
    entries()
    bar.hidden = actions.hidden = message.hidden = false
    status.textContent = mode === 'call' ? t.voiceCall + ' · ' + elapsed(Math.min(180,config.maxSeconds)) : t.voiceDictate
    languagePicker(language,locale(),t.voiceAuto,t.voiceLanguage)
    actions.before(language)
    message.textContent = current.realtime ? current.fish ? t.realtimeConsent.replace('OpenAI','Fish Audio') : t.realtimeConsent : mode === 'call' ? t.voiceConsent : t.dictateConsent
    agree.textContent = t.yes
    decline.textContent = t.no
    actions.replaceChildren(decline,agree)
    decline.focus()
  }
  async function begin(event) {
    const session = current
    if (!event.isTrusted || !session || session.started || !valid(session)) return
    session.started = true
    const t = labels()
    if (!navigator.mediaDevices?.getUserMedia || (session.realtime && !session.fish ? !window.RTCPeerConnection : !window.AudioContext || !window.AudioWorkletNode)) return finish(t.voiceMicFailed)
    language.remove()
    message.hidden = true
    meter.value = 0
    clock.textContent = '00:00'
    mute.hidden = true
    name(end,session.mode === 'call' ? t.voiceEnd : t.voiceStop)
    actions.replaceChildren(meter,clock,mute,end)
    stage(session,t.voiceConnecting)
    end.focus()
    try {
      let sdp,client
      if(session.realtime){
        const lost=()=>{if(current===session)finish(t.voiceFailed)}
        session.audio=session.fish?createVoiceSocket(lost):createVoicePeer(lost)
        if(session.fish)await session.audio.capture()
        else sdp=await session.audio.offer()
        if(!valid(session))return
        session.page=selected()
        client=await clientState(session.page)
        if(!valid(session))return
      }
      const started = await api.voiceStart({locale:language.value,mode:session.mode,consent:true,sdp,...(session.fish && {origin:location.origin}),productId:session.page?.productId,client})
      if (!valid(session)) {
        void api.voiceEnd(started.callId).catch(() => {})
        return
      }
      session.id = started.callId
      const since = Date.now()
      const limit = Math.min(config.maxSeconds,started.maxSeconds,180)
      session.until = Math.min(Date.parse(started.expiresAt),since+limit*1000)
      if (!session.id || !Number.isFinite(session.until)) throw new Error()
      if (!valid(session)) return
      session.deadline = setTimeout(() => {
        if (session === current) finish(t.voiceEnded)
      },session.until-since)
      session.timer = setInterval(() => {
        if (valid(session)) clock.textContent = elapsed(Math.floor((Date.now()-since)/1000)) + ' / ' + elapsed(limit)
      },1000)
      session.heartbeat = setInterval(async () => {
        if (!valid(session) || session.pinging) return
        session.pinging = true
        try {
          const state=await api.voicePing(session.id,session.abort.signal,session.realtime ? session.after || 0 : undefined,session.fish ? session.audio.reports() : undefined,session.refresh)
          session.refresh=undefined
          if(!valid(session))return
          if(session.fish)session.audio.carry(state.commands)
          for(const item of state.events || []){
            if(item.seq<=(session.after||0))continue
            session.after=item.seq
            await receive(item.role==='user'?{text:item.text}:item.role==='assistant'?{reply:item.text}:item,()=>valid(session))
            if(!valid(session))return
            if(item.leadForm){finish();return}
            if(item.actions?.some(a=>a.type==='add'||a.type==='set'))session.refresh=await clientState(session.page)
            if(!valid(session))return
          }
        } catch {
          if (current === session) finish(t.voiceFailed)
        } finally { session.pinging = false }
      },session.fish?700:session.realtime?2000:15000)
      if(session.realtime){
        pollStaff()
        await session.audio.answer(session.fish?started.setup:started.sdp)
      }else{
        session.audio = createVoiceAudio({
          onSpeech:() => { if (valid(session)) session.page = selected() },
          onLevel:level => { if (current === session) meter.value = level },
          onAudio:pcm => utterance(session,pcm),
          onError:() => { if (current === session) finish(t.voiceMicFailed) }
        })
        await session.audio.start()
      }
      if (!valid(session)) return
      renderMute(session)
      mute.hidden = false
      stage(session,t.voiceListening)
    } catch {
      if (current === session) finish(session.audio ? t.voiceMicFailed : t.voiceFailed)
    }
  }

  function renderMute(session) {
    name(mute,session.muted ? labels().voiceUnmute : labels().voiceMute)
    mute.setAttribute('aria-pressed',String(session.muted))
  }
  mute.onclick = async event => {
    const session = current
    if (!event.isTrusted || !session?.audio || !valid(session)) return
    session.muted = !session.muted
    ++session.revision
    meter.value = 0
    renderMute(session)
    stage(session,session.stage)
    try { await session.audio.mute(session.muted) }
    catch { if (current === session) finish(labels().voiceMicFailed) }
  }
  end.onclick = () => {
    finish(current?.mode === 'call' ? labels().voiceEnded : '')
    input.focus()
  }
  agree.onclick = begin
  decline.onclick = () => { finish(); input.focus() }
  dictate.onclick = () => offer('dictate')
  call.onclick = () => offer('call')
  const hide = () => {if (document.hidden) finish()}
  const leave = () => finish()
  document.addEventListener('visibilitychange',hide)
  window.addEventListener('pagehide',leave)
  return {
    call,dictate,bar,
    configure(settings) {
      config = settings
      name(call,labels().voiceCall)
      name(dictate,labels().voiceDictate)
      if (!available()) finish()
      else entries()
    },
    staff(active) {
      staff = active
      if (active) finish()
      else entries()
    },
    stop:leave,
    destroy() {
      finish()
      document.removeEventListener('visibilitychange',hide)
      window.removeEventListener('pagehide',leave)
    }
  }
}
