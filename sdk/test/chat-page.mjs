import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

// The files one installation loads, for tests that answer every request themselves. Run src/build.mjs first.
const types={js:'text/javascript',png:'image/png',svg:'image/svg+xml',woff2:'font/woff2'}
const names=new Set(['embed.js','native-embed.js','niwa-chat.js','native-avatar.png','native-grain.png','native-wordmark.svg',
  'native-font-latin.woff2','native-font-latin-ext.woff2','native-font-cyrillic.woff2'])
export function chatFile(pathname){
  const name=pathname.split('/').at(-1)
  if(pathname.endsWith('/site-content'))return {json:{slots:[],tests:[]}}
  if(names.has(name))return {contentType:types[name.split('.').at(-1)],headers:{'access-control-allow-origin':'*'},
    body:readFileSync(fileURLToPath(new URL('../'+name,import.meta.url)))}
}
export async function openChat(w){
  await w.locator('.niwa-morph__pill').click()
  await w.locator('.niwa-morph--open').waitFor()
}
export async function closeProduct(w){
  await w.locator('.niwa-product-focus__close:visible').click()
  await w.locator('.niwa-product-focus:visible').waitFor({state:'detached'})
}
/** Presses the option chips of the open product. Every value is one exact choice. */
export async function choose(w,...values){
  await w.locator('.niwa-product-focus__action[data-product-action=options]:visible').click()
  for(const value of values)await w.locator('.niwa-product-option:visible',{hasText:value}).click()
  await w.locator('.niwa-product-panel--options .niwa-product-panel__back:visible').click()
}
export async function send(w,text){
  await w.locator('textarea').fill(text)
  await w.locator('textarea').press('Enter')
}
