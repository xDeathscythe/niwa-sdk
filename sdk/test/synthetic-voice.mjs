// A zero-amplitude WAV exercises decoding and playback without audible output.
export function silence() {
  const chunk=Buffer.alloc(44+6400)
  chunk.write('RIFF'); chunk.writeUInt32LE(chunk.length-8,4); chunk.write('WAVEfmt ',8)
  chunk.writeUInt32LE(16,16);chunk.writeUInt16LE(1,20);chunk.writeUInt16LE(1,22)
  chunk.writeUInt32LE(16000,24);chunk.writeUInt32LE(32000,28);chunk.writeUInt16LE(2,32)
  chunk.writeUInt16LE(16,34);chunk.write('data',36);chunk.writeUInt32LE(chunk.length-44,40)
  return chunk.toString('base64')
}

export async function syntheticVoice(page) {
  await page.addInitScript(()=>{
    if (!navigator.mediaDevices) return
    let ctx,destination
    const tracks=[]
    let played=0
    const play=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){++played;return play.apply(this,args)}
    Object.defineProperty(window,'speechSynthesis',{value:{getVoices:()=>[]}})
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
      if(window.deny)throw new DOMException('Test denial','NotAllowedError')
      ctx??=new AudioContext({sampleRate:16000})
      await ctx.resume()
      destination??=ctx.createMediaStreamDestination()
      const stream=destination.stream.clone()
      tracks.push(stream.getAudioTracks()[0])
      return stream
    }})
    window.media=()=>({opened:tracks.length,live:tracks.filter(t=>t.readyState==='live').length,played})
    window.talk=async()=>{
      await ctx.resume()
      const wave=ctx.createOscillator()
      wave.frequency.value=320
      wave.connect(destination)
      wave.start(ctx.currentTime+.15)
      wave.stop(ctx.currentTime+.8)
    }
  })
}
