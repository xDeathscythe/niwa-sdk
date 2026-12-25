// node --import this file: the two OpenAI hosts are the local stand-in at OPENAI_STAND_IN. Any other host but this computer is refused.
const real=globalThis.fetch,here=process.env.OPENAI_STAND_IN
globalThis.fetch=(input,init)=>{
  const url=new URL(input)
  if(['auth.openai.com','api.openai.com'].includes(url.hostname))return real(here+url.pathname+url.search,init)
  if(url.hostname!=='127.0.0.1')return Promise.reject(Error('A test must stay on this computer: '+url.hostname))
  return real(input,init)
}
