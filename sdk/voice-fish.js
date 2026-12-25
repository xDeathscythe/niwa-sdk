import './voice-protocol.js'
import './voice-socket.js'

// A call over Fish Audio. This browser holds Fish's socket (voice-socket.js) and tells the Niwa server with each ping what it
// heard and which tool the model asked for. The server's answers come back as numbered commands.
export function createVoiceSocket(onError){
  let stream,line,stopped=false,reports=[],carried=0
  const stop=()=>{
    stopped=true
    line?.close()
    stream?.getTracks().forEach(track=>track.stop())
  }
  return {
    async capture(){
      const sound=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}})
      stream=sound
      if(stopped)return stop()
      const [track]=sound.getAudioTracks()
      if(!track)throw Error('Microphone unavailable.')
      track.onended=()=>{if(!stopped)onError()}
    },
    answer(setup){
      line=globalThis.NiwaVoiceSocket({stream,setup,connected(){},ended(){if(!stopped)onError()},report(item){
        const last=reports.at(-1)
        if(item.type==='delta' && last?.type==='delta' && last.role===item.role)last.text+=item.text
        else reports.push({...item})
      }})
    },
    reports:()=>reports.splice(0,40),
    carry(commands=[]){
      for(const command of commands)if(command.n>carried){carried=command.n;line?.command(command)}
    },
    async mute(value){for(const track of stream?.getAudioTracks()||[])track.enabled=!value},
    stop
  }
}
