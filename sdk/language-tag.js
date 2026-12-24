/**
 * The first usable language of the list. Sites and themes also write `en_US`, and one invalid tag makes every date and price
 * throw. Serbian without a script stays `sr`, because the chat writes it in Latin letters.
 */
export function languageTag(...tags){
  for(const tag of tags){
    try{
      const locale=new Intl.Locale(String(tag||'').trim().replaceAll('_','-'))
      return locale.language==='sr' && !locale.script?'sr':locale.toString()
    }catch{/* Try the next one. */}
  }
  return 'en'
}
