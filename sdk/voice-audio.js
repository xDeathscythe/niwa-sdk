// One module for both the same-origin admin worklet and the bundled storefront.
function registerCapture() {
  class Capture extends AudioWorkletProcessor {
    constructor() {
      super()
      this.pcm=new DataView(new ArrayBuffer(16000*20*2))
      this.epoch=0
      this.noise=0
      this.reset()
      this.port.onmessage=({data})=>{this.epoch=data; this.reset()}
    }
    reset() {
      if (this.count) new Uint8Array(this.pcm.buffer,0,this.count*2).fill(0)
      this.count=this.energy=this.crossings=this.voiced=this.silent=this.last=this.previous=this.frames=0
    }
    frame() {
      // 20 ms frames. Reject stationary hum and high-frequency noise, then use a lower gate within speech.
      const rms=Math.sqrt(this.energy/320)
      const threshold=Math.max(0.012,this.noise*2.5)
      const speech=this.crossings+(this.previous||this.crossings)>=6 && this.crossings<115 && rms>threshold*(this.voiced?0.65:1)
      this.previous=this.crossings
      const epoch=this.epoch
      if (speech) {
        if (!this.voiced) this.port.postMessage({epoch,speech:true})
        this.voiced++
        this.silent=0
      } else if (this.voiced) this.silent++
      else {
        this.noise+=0.04*(Math.min(rms,0.05)-this.noise)
        this.count=0
      }
      if (++this.frames%5===0) this.port.postMessage({epoch,level:Math.min(1,rms*6)})
      this.energy=this.crossings=0
      if (this.silent>=32 || this.count===320000) {
        if (this.voiced>=15) {
          const length=this.count-Math.max(0,this.silent-8)*320
          const audio=this.pcm.buffer.slice(0,length*2)
          this.epoch=0
          this.port.postMessage({epoch,audio},[audio])
        }
        this.reset()
      }
    }
    process(inputs) {
      const input=inputs[0][0]
      if (input && this.epoch) {
        for (let i=0;i<input.length;i++) {
          const value=Math.max(-1,Math.min(1,input[i]))
          this.pcm.setInt16(this.count*2,Math.round(value*(value<0?32768:32767)),true)
          this.energy+=value*value
          if ((value>=0)!==(this.last>=0)) this.crossings++
          this.last=value
          if (++this.count%320===0) {
            this.frame()
            if (!this.epoch) break
          }
        }
      }
      // The output remains silent. Microphone audio never goes to the speakers.
      return true
    }
  }
  registerProcessor('niwa-voice',Capture)
}

if (typeof AudioWorkletProcessor==='function') registerCapture()

async function install(context,workletUrl) {
  const url=workletUrl || URL.createObjectURL(new Blob(['('+registerCapture.toString()+')()'],{type:'text/javascript'}))
  try { await context.audioWorklet.addModule(url,{credentials:'omit'}) }
  finally { if (!workletUrl) URL.revokeObjectURL(url) }
}

function base64(buffer) {
  const bytes=new Uint8Array(buffer)
  if (bytes.toBase64) return bytes.toBase64()
  let raw=''
  for (let i=0;i<bytes.length;i+=8192) raw+=String.fromCharCode(...bytes.subarray(i,i+8192))
  return btoa(raw)
}

function localVoice(language) {
  const locale=tag=>{
    try {return new Intl.Locale(tag.replaceAll('_','-')).maximize()} catch {return null}
  }
  const target=locale(language||document.documentElement.lang||navigator.language)
  if (!target) return
  let match
  for (const voice of globalThis.speechSynthesis?.getVoices() || []) {
    if (voice.localService!==true) continue
    const lang=locale(voice.lang)
    if (lang?.baseName===target.baseName) return voice
    if (lang?.language===target.language && lang.script===target.script) match??=voice
  }
  return match
}

// onAudio must await the whole reply, including play(). The microphone resumes after the echo tail.
export function createVoiceAudio({onAudio,onError,onLevel,onSpeech,workletUrl}) {
  let active,waiting,muted=false,stopped=false,started=false

  function quiet(s) {
    clearTimeout(s.timer)
    s.track.enabled=false
    s.node.port.postMessage(0)
    s.epoch++
    onLevel?.(0)
  }
  function listen(s,delay=160) {
    if (!s?.node || s!==active || waiting || s.cancel) return
    clearTimeout(s.timer)
    s.timer=setTimeout(()=>{
      s.track.enabled=true
      s.node.port.postMessage(++s.epoch)
    },delay)
  }
  function release() {
    const s=active
    active=null
    if (!s) return
    s.end()
    clearTimeout(s.timer)
    s.cancel?.()
    if (s.node) {
      s.node.port.close()
      s.node.disconnect()
    }
    s.source?.disconnect()
    s.stream?.getTracks().forEach(track=>track.stop())
    s.ctx.close().catch(()=>{})
    onLevel?.(0)
  }
  function stop() {
    stopped=true
    release()
  }
  function fail(error) {
    stop()
    onError?.(error)
  }
  async function receive(s,data) {
    if (s!==active || data.epoch!==s.epoch) return
    try {
      if (data.speech) onSpeech?.()
      if (data.level!==undefined) onLevel?.(data.level)
      if (!data.audio || s!==active) return
      waiting=s
      quiet(s)
      try { await onAudio(base64(data.audio)) }
      finally { waiting=null; listen(active) }
    } catch (error) { if (active===s) fail(error) }
  }

  async function open(s) {
    if (s.ctx.sampleRate!==16000 || !s.ctx.audioWorklet || !navigator.mediaDevices?.getUserMedia)
      throw new Error('Voice capture is unavailable in this browser')
    const url=workletUrl && new URL(workletUrl,location.href)
    if (url && (url.origin!==location.origin || url.username || url.password))
      throw new Error('Use a same-origin audio worklet')
    const permission=navigator.mediaDevices.getUserMedia({
      audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}
    }).then(stream=>{
      if (s!==active) return stream.getTracks().forEach(track=>track.stop())
      s.stream=stream
      s.track=stream.getAudioTracks()[0]
      s.track.enabled=false
      s.track.onended=()=>{ if (s===active) fail(new Error('Microphone disconnected')) }
    })
    await Promise.all([permission,s.ctx.resume(),install(s.ctx,url?.href)])
    if (active!==s) return false
    if (s.track.readyState==='ended') throw new Error('Microphone disconnected')
    s.source=s.ctx.createMediaStreamSource(s.stream)
    s.node=new AudioWorkletNode(s.ctx,'niwa-voice',{channelCount:1,channelCountMode:'explicit',outputChannelCount:[1]})
    s.node.onprocessorerror=()=>{ if (s===active) fail(new Error('Microphone processing failed')) }
    s.node.port.onmessage=({data})=>receive(s,data)
    s.source.connect(s.node)
    s.node.connect(s.ctx.destination)
    listen(s,0)
    return true
  }

  async function start() {
    started=true
    if (stopped || muted) return false
    if (active) return active.ready
    const s={ctx:new AudioContext({sampleRate:16000}),epoch:0}
    active=s
    const ended=new Promise(resolve=>{s.end=()=>resolve(false)})
    s.ready=Promise.race([open(s),ended]).catch(error=>{
      if (s!==active) return false
      release()
      throw error
    })
    return s.ready
  }

  function mute(flag) {
    if (stopped || muted===Boolean(flag)) return
    muted=Boolean(flag)
    if (muted) release()
    else if (started) start().catch(fail)
  }

  async function play(wav,text,language) {
    const s=active
    if (!s?.node || (waiting && waiting!==s)) return false
    s.cancel?.()
    quiet(s)
    return new Promise((resolve,reject)=>{
      let halt
      function finish(success,error) {
        if (s.cancel!==cancel) return
        s.cancel=null
        listen(s)
        if (error) reject(error)
        else resolve(success)
      }
      function cancel() {
        finish(false)
        halt?.()
      }
      s.cancel=cancel
      try {
        if (wav) {
          const bytes=Uint8Array.fromBase64?Uint8Array.fromBase64(wav):Uint8Array.from(atob(wav),c=>c.charCodeAt(0))
          const header=new DataView(bytes.buffer)
          if (bytes.length<12 || header.getUint32(0)!==0x52494646 || header.getUint32(8)!==0x57415645)
            throw new Error('Invalid WAV response')
          s.ctx.decodeAudioData(bytes.buffer).then(buffer=>{
            if (s.cancel!==cancel) return
            const source=s.ctx.createBufferSource()
            source.buffer=buffer
            source.connect(s.ctx.destination)
            source.onended=()=>{source.disconnect(); finish(true)}
            halt=()=>source.stop()
            source.start()
          }).catch(error=>finish(false,error))
        } else {
          const voice=text && localVoice(language)
          if (!voice || speechSynthesis.speaking || speechSynthesis.pending) return finish(false)
          const message=new SpeechSynthesisUtterance(text)
          message.voice=voice
          message.lang=voice.lang
          message.onend=()=>finish(true)
          message.onerror=()=>finish(false)
          halt=()=>speechSynthesis.cancel()
          speechSynthesis.speak(message)
        }
      } catch (error) { finish(false,error) }
    })
  }
  return {start,mute,play,stop}
}
