import {framer} from '@framer/plugin'
import {start} from './installer.js'

framer.showUI({width:340,height:510})
start({
  apply:'Add to footer',remove:'Remove matching code',bookingOnly:false,
  help:'Use one widget per site. Leave the service blank for a shop. Adding the code changes only the draft.',
  async change({code,clear}){
    const before=(await framer.getCustomCode()).bodyEnd
    if(before.disabled)return 'This snippet is disabled. Review your project settings.'
    if(before.html && before.html!==code)return 'Different code is already installed. Review it before changing the footer.'
    if(clear && before.html!==code)return 'No matching snippet found.'
    if(!clear && before.html===code)return 'The matching code is already installed.'
    if(!framer.isAllowedTo('setCustomCode'))return 'Editing custom code requires permission in this project.'
    const html=clear?null:code
    await framer.setCustomCode({location:'bodyEnd',html})
    const after=(await framer.getCustomCode()).bodyEnd
    if(after.html!==html || (!clear && after.disabled))return 'The change could not be verified. Check the site settings.'
    return clear?'Code removed from the draft.':'Footer updated in the draft. Publish when ready and check the widget on your domain.'
  }
})
