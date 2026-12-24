import {footer} from '../../client/embed-snippet.js'

const hub='https://hub.niwachat.com'
const valid=value=>/^[a-z0-9][a-z0-9_-]{0,62}$/.test(value)
export function start(adapter){
  const form=document.querySelector('form')
  const {store,service}=form.elements
  const preview=form.querySelector('textarea'),status=form.querySelector('output')
  const apply=document.querySelector('#apply'),remove=document.querySelector('#remove'),copy=document.querySelector('#copy')
  apply.textContent=adapter.apply
  remove.textContent=adapter.remove
  document.querySelector('#help').textContent=adapter.help
  function update(){
    const validIds=valid(store.value) && (!service.value || valid(service.value))
    preview.value=validIds?footer(hub,store.value,service.value):''
    copy.disabled=!validIds
    apply.disabled=!validIds || (adapter.bookingOnly && !service.value)
    remove.disabled=!validIds
    status.value=!validIds && (store.value || service.value)?'Use lowercase letters, numbers, underscores and hyphens. Start each ID with a letter or number.':''
  }
  // Accept only the exact public script produced by Niwa. Pasted markup is never mounted or executed.
  store.onpaste=event=>{
    const text=event.clipboardData.getData('text/plain').trim()
    if(valid(text))return
    event.preventDefault()
    const id=text.length<=512 && text.match(/ data-store="([^"]+)"/)?.[1]
    const booking=id && text.match(/ data-service="([^"]+)"/)?.[1]
    const matched=id && valid(id) && (!booking || valid(booking)) && text===footer(hub,id,booking)
    store.value=matched?id:''
    service.value=matched && booking?booking:''
    update()
    status.value=matched?'Review the account and code before applying.':'Paste one unchanged script from Niwa Hub or enter the public IDs.'
  }
  form.oninput=update
  update()
  copy.onclick=async()=>{
    try{await navigator.clipboard.writeText(preview.value);status.value='Code copied.'}
    catch{preview.select();status.value='Copy the selected code.'}
  }
  async function change(clear){
    if((clear?remove:apply).disabled)return
    if(preview.value!==footer(hub,store.value,service.value))return update()
    store.disabled=service.disabled=apply.disabled=remove.disabled=copy.disabled=true
    let message
    try{message=await adapter.change({store:store.value,code:preview.value,clear})}
    catch{message='Could not confirm this change. Check your editor permissions and the current project.'}
    finally{store.disabled=service.disabled=false;update();status.value=message}
  }
  form.onsubmit=event=>{event.preventDefault();void change(false)}
  remove.onclick=()=>change(true)
}
