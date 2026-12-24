import {start} from './installer.js'

const key='data-niwa-booking'
start({
  apply:'Link booking button',remove:'Unlink selected button',bookingOnly:true,
  help:'Paste once in Site settings → Footer code. To link the calendar, choose a service and a button with no destination.',
  async change({store,clear}){
    const selected=await webflow.getSelectedElement()
    if(selected?.type!=='Link' || !selected.customAttributes)return 'Select a Webflow button or link first.'
    const before=await selected.getCustomAttribute(key)
    if(before!==null && before!==store)return 'The selected element uses another store. Its settings are unchanged.'
    if(clear){
      if(before!==store)return 'No matching button found.'
      await selected.removeCustomAttribute(key)
    }else{
      if(before===store)return 'This button is already linked.'
      if(![null,'','#'].includes(await selected.getTarget()))return 'Choose a button without an existing destination.'
      await selected.setCustomAttribute(key,store)
    }
    const after=await selected.getCustomAttribute(key)
    if(after!==(clear?null:store))return 'Check the custom attributes before publishing.'
    return clear?'Button unlinked. The site footer is unchanged.':'Button linked. Verify the footer code before publishing.'
  }
})
