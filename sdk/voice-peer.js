// The SDK exchanges SDP through its own server. Browser audio uses the negotiated peer directly.
export function createVoicePeer(onError){
  const peer=new RTCPeerConnection()
  const audio=document.createElement('audio')
  audio.autoplay=true
  audio.setAttribute('playsinline','')
  peer.createDataChannel('oai-events')
  let track,sender,closed=false,revision=0
  async function capture(){
    const n=++revision
    const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}})
    const mic=stream.getAudioTracks()[0]
    if(closed || n!==revision || !mic){stream.getTracks().forEach(t=>t.stop());return}
    track=mic
    mic.onended=()=>{if(!closed && track===mic)onError()}
    if(sender)await sender.replaceTrack(mic)
    else sender=peer.addTrack(mic,stream)
  }
  peer.ontrack=({track,streams})=>{
    if(closed)return
    audio.srcObject=streams[0] || new MediaStream([track])
    audio.play().catch(()=>{if(!closed)onError()})
  }
  peer.onconnectionstatechange=()=>{
    if(!closed && ['failed','closed'].includes(peer.connectionState))onError()
  }
  return {
    async offer(){
      await capture()
      if(closed || !track)throw Error('Microphone unavailable.')
      await peer.setLocalDescription(await peer.createOffer())
      return peer.localDescription.sdp
    },
    answer:sdp=>peer.setRemoteDescription({type:'answer',sdp}),
    async mute(value){
      if(value){
        ++revision
        track?.stop()
        track=null
        await sender?.replaceTrack(null)
      }else await capture()
    },
    stop(){
      if(closed)return
      closed=true
      track?.stop()
      audio.pause()
      audio.srcObject=null
      peer.close()
    }
  }
}
