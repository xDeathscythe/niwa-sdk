// What a visitor, a search engine and an agent get from one site, in a form that can be compared
// between platforms. Order and wording count. Class names, wrappers and white space do not.
import {parse} from 'parse5'

const clean=text=>text.replace(/\s+/g,' ').trim()
const attr=(node,name)=>node.attrs?.find(a=>a.name===name)?.value
function* all(node){yield node;for(const child of [...(node.childNodes??[]),...(node.content?[node.content]:[])])yield* all(child)}
const text=node=>node.nodeName==='#text'?node.value:['script','style','template'].includes(node.nodeName)?'':(node.childNodes??[]).map(text).join(' ')
const address=(value,origin)=>{
  if(!value)return value
  const url=new URL(value,origin)
  url.searchParams.sort()
  return url.href.replaceAll(origin,'{origin}')
}
const data=value=>Array.isArray(value)?value.map(data):value && typeof value==='object'
  ?Object.fromEntries(Object.keys(value).sort().filter(key=>value[key]!==null&&value[key]!==undefined).map(key=>[key,data(value[key])])):value

export function lookAt(html,origin){
  const nodes=[...all(parse(html))]
  const of=(...names)=>nodes.filter(node=>names.includes(node.nodeName))
  const meta=name=>{const node=of('meta').find(n=>attr(n,'name')===name||attr(n,'property')===name);return node && attr(node,'content')?.replaceAll(origin,'{origin}')}
  const link=rel=>of('link').filter(node=>attr(node,'rel')===rel)
  const main=of('main')[0]
  const inside=main?[...all(main)]:[]
  const names=['description','robots','og:type','og:title','og:description','og:url','og:site_name','og:locale','og:image','og:image:width','og:image:height','og:image:alt','article:published_time','article:modified_time','twitter:card']
  const json=of('script').filter(node=>attr(node,'type')==='application/ld+json').map(node=>JSON.parse(node.childNodes[0].value.replaceAll(origin,'{origin}')))
  return {
    language:attr(of('html')[0],'lang'),
    title:of('title').filter(node=>node.parentNode.nodeName!=='svg').map(text).map(clean)[0],
    meta:Object.fromEntries(names.map(name=>[name,meta(name)]).filter(([,value])=>value).map(([name,value])=>[name,name.endsWith('image')?address(value.replace('{origin}',origin),origin):name.endsWith('_time')?new Date(value).toISOString():name==='robots'?value.replace(/\s/g,''):value])),
    canonical:link('canonical').map(node=>address(attr(node,'href'),origin)),
    alternate:link('alternate').map(node=>[(attr(node,'hreflang')||attr(node,'type')||'').toLowerCase(),address(attr(node,'href'),origin)]).sort(),
    structured:data(json),
    header:clean(of('header').filter(node=>!inside.includes(node)).map(text).join(' ')),
    text:clean(main?text(main):''),
    footer:clean(of('footer').filter(node=>!inside.includes(node)).map(text).join(' ')),
    headings:inside.filter(node=>/^h[1-6]$/.test(node.nodeName)).map(node=>node.nodeName+' '+clean(text(node))),
    links:of('a').map(node=>[clean(text(node)),address(attr(node,'href'),origin),attr(node,'target')||'',attr(node,'hreflang')||'']),
    images:of('img').map(node=>[attr(node,'alt'),address(attr(node,'src'),origin),attr(node,'width'),attr(node,'height'),attr(node,'loading')||'',(attr(node,'srcset')||'').split(', ').filter(Boolean).map(part=>{const [url,size]=part.split(' ');return size+' '+address(url,origin)})]),
    anchors:inside.filter(node=>node.nodeName==='section').map(node=>attr(node,'id')||''),
    form:inside.filter(node=>['form','input','textarea','button'].includes(node.nodeName)).map(node=>[node.nodeName,...['action','method','name','type','value','autocomplete','maxlength','minlength'].map(name=>attr(node,name)??''),attr(node,'required')!==undefined]),
    media:of('site-media').map(node=>['kind','src','loop','label'].map(name=>attr(node,name)??'')),
    niwa:of('script').filter(node=>attr(node,'data-store')).map(node=>[attr(node,'src'),attr(node,'data-store'),attr(node,'data-locale')])
  }
}
