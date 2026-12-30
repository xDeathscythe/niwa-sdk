import {el} from './chat-panel.js'
import {voiceControls} from './voice.js'

// Dictation and calls sit next to the send button, as in the original chat. Permission and call state are a card in the conversation.
export function visitorVoice({api,host,input,panels,t,locale,settings,isOpen,busy,selected,clientState,pollStaff,receive}){
  const state={get hidden(){return !isOpen()},get isConnected(){return host.isConnected},hasAttribute:()=>busy()}
  const voice=voiceControls({api,el,panel:state,input,labels:()=>t,locale:()=>locale,selected,clientState,pollStaff,receive})
  const send=host.querySelector('.niwa-morph__send,.niwa-center__send')
  for(const button of [voice.dictate,voice.call]){
    button.dataset.niwaVoice=''
    // The card opens first, so the permission question can take focus.
    const start=button.onclick
    button.onclick=()=>{panels.show('voice',voice.bar);start()}
    send.before(button)
  }
  voice.configure(settings)
  return voice
}
