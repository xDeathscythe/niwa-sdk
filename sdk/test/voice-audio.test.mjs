import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {readFile} from 'node:fs/promises'
import {build} from 'esbuild'
import {chromium} from 'playwright-core'

const moduleURL=new URL('../voice-audio.js',import.meta.url)
test('Voice worklet gates silence, clicks and noise, preserves PCM16LE, and limits continuous speech to 20 seconds',async t=>{
  const messages=[]
  let Capture
  globalThis.AudioWorkletProcessor=class {port={postMessage:event=>messages.push(event)}}
  globalThis.registerProcessor=(_,processor)=>{Capture=processor}
  t.after(()=>{delete globalThis.registerProcessor;delete globalThis.AudioWorkletProcessor})
  await import(moduleURL.href+'?processor')
  const mic=new Capture()
  const enable=data=>mic.port.onmessage({data})
  const feed=(frames,frequency=0,amplitude=0.5)=>{
    const samples=new Float32Array(frames*320)
    for(let i=0;i<samples.length;i++)samples[i]=amplitude*Math.sin(i*2*Math.PI*frequency/16000)
    for(let i=0;i<samples.length;i+=128)mic.process([[samples.subarray(i,i+128)]])
  }
  const audio=()=>messages.filter(m=>m.audio)
  enable(1)
  feed(40)
  feed(100,450,.002)
  feed(80,50)
  feed(100,60)
  feed(80,6200)
  feed(40)
  feed(14,1000)
  feed(40)
  assert.equal(audio().length,0)
  enable(2)
  feed(15,1000)
  feed(32)
  assert.equal(audio().length,1)
  const bytes=Buffer.from(audio()[0].audio)
  assert.equal(bytes.length,(15+8)*320*2)
  assert.equal(bytes.readInt16LE(8),16384)
  assert.equal(bytes.readInt16LE(24),-16384)
  assert.equal(messages.filter(m=>m.epoch===2 && m.speech).length,1)
  feed(60,1000)
  feed(35)
  assert.equal(audio().length,1)
  enable(3)
  feed(1020,300)
  assert.equal(audio()[1].audio.byteLength,640000)
  assert.equal(audio()[1].epoch,3)
  enable(4)
  feed(25,300)
  enable(0)
  feed(40)
  enable(5)
  feed(40)
  assert.equal(audio().length,2)
})

function wav(seconds) {
  const size=16000*seconds*2
  const data=Buffer.alloc(44+size)
  data.write('RIFF',0)
  data.writeUInt32LE(size+36,4)
  data.write('WAVEfmt ',8)
  data.writeUInt32LE(16,16)
  data.writeUInt16LE(1,20)
  data.writeUInt16LE(1,22)
  data.writeUInt32LE(16000,24)
  data.writeUInt32LE(32000,28)
  data.writeUInt16LE(2,32)
  data.writeUInt16LE(16,34)
  data.write('data',36)
  data.writeUInt32LE(size,40)
  return data.toString('base64')
}

async function browserFixture(t,admin) {
  const source=await readFile(moduleURL,'utf8')
  const bundled=await build({stdin:{contents:source},write:false,format:'esm',bundle:true,minify:true})
  const server=createServer((req,res)=>{
    if (req.url==='/voice-audio.js' || req.url==='/bundle.js') {
      res.setHeader('Content-Type','text/javascript')
      res.end(req.url==='/voice-audio.js'?source:bundled.outputFiles[0].text)
    } else {
      res.setHeader('Content-Type','text/html')
      if(admin)res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'")
      res.end('<!doctype html><html lang="de"><body>Voice test</body></html>')
    }
  }).listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>server.close())
  const browser=await chromium.launch({channel:process.env.NIWA_BROWSER || 'chrome',args:['--disable-background-networking','--use-fake-device-for-media-stream','--mute-audio']})
  t.after(()=>browser.close())
  const page=await browser.newPage()
  page.setDefaultTimeout(10000)
  const errors=[]
  const origin='http://127.0.0.1:'+server.address().port
  page.on('request',req=>{if (new URL(req.url()).origin!==origin) errors.push('Unexpected network destination')})
  page.on('pageerror',err=>errors.push(err.message))
  await page.goto(origin)
  await page.evaluate(async admin=>{
    const {createVoiceAudio}=await import(admin?'/voice-audio.js':'/bundle.js')
    window.tracks=[]
    window.contexts=[]
    const source=new AudioContext({sampleRate:48000})
    const destination=source.createMediaStreamDestination()
    await source.resume()
    window.tone=duration=>{
      const oscillator=source.createOscillator()
      oscillator.connect(destination)
      const at=source.currentTime+.15
      oscillator.start(at)
      oscillator.stop(at+duration)
    }
    window.AudioContext=class extends AudioContext {
      constructor(options){super(options);contexts.push(this)}
    }
    window.fakeMic=()=>{
      const stream=destination.stream.clone()
      tracks.push(stream.getAudioTracks()[0])
      return stream
    }
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>fakeMic(),writable:true})
    window.create=options=>createVoiceAudio({...options,workletUrl:admin?'/voice-audio.js':undefined})
  },admin)
  t.after(()=>assert.deepEqual(errors,[]))
  return page
}

test('Bundled microphone resamples synthetic 48 kHz input, gates replies and cancels late playback',async t=>{
  const page=await browserFixture(t,false)
  await page.evaluate(async wav=>{
    window.events=[]
    window.session=create({
      onSpeech:()=>events.push('speech'),onError:error=>events.push(error.message),
      onAudio:async pcm=>{
        events.push(atob(pcm).length)
        await new Promise(resolve=>{window.answer=resolve})
        const played=await session.play(wav)
        if (played) window.enabledAtEnd=tracks[0].enabled
        events.push(played)
      }
    })
    await session.start()
  // The interfering tone starts 150 ms later and lasts 400 ms. Keep it inside playback.
  },wav(0.75))
  await page.waitForFunction(()=>tracks[0].enabled)
  await page.evaluate(()=>tone(.65))
  await page.waitForFunction(()=>window.answer)
  const [start,bytes]=await page.evaluate(()=>events)
  assert.equal(start,'speech')
  assert.ok(bytes>19000 && bytes<31000,bytes)
  assert.equal(await page.evaluate(()=>tracks[0].enabled),false)
  await page.evaluate(()=>{tone(.4);answer()})
  await page.waitForFunction(()=>events[2]===true)
  assert.equal(await page.evaluate(()=>enabledAtEnd),false)
  await page.waitForFunction(()=>tracks[0].enabled)
  assert.equal(await page.evaluate(()=>events.length),3)
  await page.evaluate(()=>{window.answer=null;tone(.5)})
  await page.waitForFunction(()=>window.answer)
  await page.evaluate(()=>{session.mute(true);session.mute(false)})
  await page.waitForFunction(()=>tracks[1]?.readyState==='live' && contexts[1].state==='running')
  assert.equal(await page.evaluate(()=>tracks[1].enabled),false)
  await page.evaluate(()=>answer())
  await page.waitForFunction(()=>tracks[1]?.enabled)
  assert.equal(await page.evaluate(()=>events.at(-1)),false)
  assert.equal(await page.evaluate(()=>tracks[0].readyState),'ended')
  await page.evaluate(()=>session.stop())
  assert.deepEqual(await page.evaluate(()=>tracks.map(t=>t.readyState)),['ended','ended'])
})

test('Admin CSP allows its own worklet. Stop during permission and permission denial release all resources.',async t=>{
  const page=await browserFixture(t,true)
  const result=await page.evaluate(async()=>{
    const mic=navigator.mediaDevices
    const instance=create({})
    mic.getUserMedia=()=>new Promise(resolve=>{window.grant=resolve})
    const starting=instance.start()
    instance.stop()
    const started=await starting
    grant(fakeMic())
    await Promise.resolve()
    mic.getUserMedia=async()=>{throw new DOMException('Denied','NotAllowedError')}
    const denied=await create({}).start().catch(e=>e.name)
    mic.getUserMedia=async()=>fakeMic()
    window.session=create({})
    const ready=await session.start()
    return {started,denied,ready,closed:tracks[0].readyState}
  })
  assert.deepEqual(result,{started:false,denied:'NotAllowedError',ready:true,closed:'ended'})
  await page.waitForFunction(()=>tracks[1].enabled)
  await page.evaluate(wav=>{
    const start=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){window.playbackStarted=true;return start.apply(this,args)}
    window.playing=session.play(wav)
  },wav(10))
  await page.waitForFunction(()=>window.playbackStarted && !tracks[1].enabled)
  assert.equal(await page.evaluate(()=>{session.stop();return playing}),false)
  await page.waitForFunction(()=>contexts.every(ctx=>ctx.state==='closed'))
  assert.equal(await page.evaluate(()=>tracks.every(t=>t.readyState==='ended')),true)
})

test('Text playback uses only local BCP 47 voices, honors script and cancellation, and never sends bytes externally',async t=>{
  const page=await browserFixture(t,false)
  const result=await page.evaluate(async()=>{
    const voices=[{lang:'de-DE',localService:false},{lang:'sr-Cyrl-RS',localService:true},
      {lang:'fr-FR',localService:true},{lang:'fr_CA',localService:true}]
    const spoken=[]
    let cancelled=0
    Object.defineProperty(window,'speechSynthesis',{value:{
      getVoices:()=>voices,speak:s=>spoken.push(s),cancel:()=>{cancelled++}
    }})
    window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}}
    const player=create({})
    await player.start()
    const remote=await player.play('','Guten Tag','de-DE')
    const wrongScript=await player.play('','Dobar dan','sr-Latn-RS')
    const local=player.play('','Bonjour','fr-CA')
    spoken[0].onend()
    const pending=player.play('','Bonjour','fr-BE')
    player.mute(true)
    player.stop()
    return {remote,wrongScript,local:await local,pending:await pending,cancelled,langs:spoken.map(s=>s.voice.lang)}
  })
  assert.deepEqual(result,{remote:false,wrongScript:false,local:true,pending:false,cancelled:1,langs:['fr_CA','fr-FR']})
})

test('An ended track releases the session. Late decoding cannot play after cancellation.',async t=>{
  const page=await browserFixture(t,true)
  const result=await page.evaluate(async wav=>{
    const errors=[]
    const player=create({onError:e=>errors.push(e.message)})
    await player.start()
    const malformed=await player.play('YWJj').catch(error=>error.message)
    const ctx=contexts[0]
    let decoded,played=0
    ctx.decodeAudioData=()=>new Promise(resolve=>{decoded=resolve})
    ctx.createBufferSource=()=>{played++;throw Error('Late playback')}
    const reply=player.play(wav)
    tracks[0].dispatchEvent(new Event('ended'))
    decoded(null)
    return {malformed,completed:await reply,played,errors,restarted:await player.start()}
  },wav(.4))
  assert.deepEqual(result,{malformed:'Invalid WAV response',completed:false,played:0,errors:['Microphone disconnected'],restarted:false})
  await page.waitForFunction(()=>tracks[0].readyState==='ended' && contexts[0].state==='closed')
})
