// Whisper's multilingual language IDs. A listener can override automatic language detection for a short utterance.
const languages='af am ar as az ba be bg bn bo br bs ca cs cy da de el en es et eu fa fi fo fr gl gu ha haw he hi hr ht hu hy id is it ja jw ka kk km kn ko la lb ln lo lt lv mg mi mk ml mn mr ms mt my ne nl nn no oc pa pl ps pt ro ru sa sd si sk sl sn so sq sr su sv sw ta te tg th tk tl tr tt uk ur uz vi yi yo zh yue'.split(' ')

export function languagePicker(select,locale,automatic,label){
  const lang=new Intl.DisplayNames([locale],{type:'language'})
  const selected=select.value || 'auto'
  select.setAttribute('aria-label',label)
  select.replaceChildren(new Option(automatic,'auto'))
  for(const [name,id] of languages.map(id=>[lang.of(id),id]).sort((a,b)=>a[0].localeCompare(b[0],locale))){
    select.add(new Option(name,id))
  }
  select.value=selected
}

