import {parse} from '@babel/parser'
import {Parser} from 'parse5'
import {planFile} from './install-files.js'
import {footer} from './embed-snippet.js'
import {tanstackDocument} from './install-tanstack.js'

const marker='niwa-sdk'
const alias='NiwaStorefront'
export function snippet(origin,{store,service,app}){
  if(app==='next' || app==='tanstack')return '<'+alias+(service?' workspaceBase="'+origin+'" serviceId="'+service+'"':' base="'+origin+'"')+' store="'+store+'" />'
  return footer(origin,store,service)
}
const conflict=file=>Error('Existing or customized Niwa installation preserved in '+file+'. Review the file before changing it.')
const replace=(s,start,end,text='')=>s.slice(0,start)+text+s.slice(end)

function embedScript(src,hasStore,origin){
  if(!src || !URL.canParse(src,origin))return false
  const url=new URL(src,origin)
  return ['/embed.js','/native-embed.js'].includes(url.pathname) && (hasStore || url.origin===origin)
}

function importsWidget(node,managed=false){
  if(node.type!=='ImportDeclaration')return false
  // Installed before 0.1.85 under the former name @niwa/sdk.
  const path=node.source.value.replace(/^@niwa\/sdk(?=\/|$)/,'@niwachat/sdk')
  if(['@niwachat/sdk/embed.js','@niwachat/sdk/native-embed.js'].includes(path))return true
  if(!['@niwachat/sdk','@niwachat/sdk/react','@niwachat/sdk/native-visitor','@niwachat/sdk/native-react'].includes(path))return false
  return node.specifiers.some(spec=>spec.type!=='ImportSpecifier' ||
    ['mountNiwa','mountNativeVisitor'].includes(spec.imported.name)||
    (['Niwa','NiwaAppointments'].includes(spec.imported.name) && (!managed || spec.local.name!==alias)))
}

function checkModule(file,node,src){
  // Vite resolves its root-relative module URLs from the project. Inspect source, never execute it.
  if(src && (/^[a-z][\w+.-]*:/i.test(src)||src.startsWith('//')))return
  const entry=src?.split(/[?#]/,1)[0].replace(/^\//,'')
  if(entry && !/\.[cm]?[jt]sx?$/.test(entry))return
  const code=entry?planFile(entry,s=>s).original:node.childNodes[0]?.value
  if(!code)return
  const {program}=parseLayout(entry||file,code)
  if(program.body.some(n=>importsWidget(n)))throw conflict(entry||file)
}

// parse5 otherwise recovers from multiple bodies and may silently select a later closing tag.
class StorefrontParser extends Parser {
  onStartTag(token){
    if(token.tagName==='body' && this.seenBody)throw Error('Multiple body elements')
    if(token.tagName==='body')this.seenBody=true
    super.onStartTag(token)
  }
  onEndTag(token){
    if(token.tagName==='body' && this.closedBody)throw Error('Multiple body endings')
    if(token.tagName==='body')this.closedBody=true
    super.onEndTag(token)
  }
}

function htmlEdit(file,original,flags,origin){
  const script=snippet(origin,flags)
  const before='<!-- '+marker+' -->'
  const block=before+script+'<!-- /'+marker+' -->'
  const scripts=[],markers=[]
  // HTML treats text in the head as the beginning of an implicit body. Preserve all source offsets.
  const markup=flags.app==='sveltekit'?original.replaceAll('%sveltekit.head%',token=>' '.repeat(token.length)):original
  const doc=StorefrontParser.parse(markup,{sourceCodeLocationInfo:true,onParseError:error=>{
    if(error.code!=='missing-doctype')throw Error('Expected valid HTML in '+file)
  }})
  const body=doc.childNodes.find(n=>n.tagName==='html')?.childNodes.find(n=>n.tagName==='body')
  const position=body?.sourceCodeLocation?.endTag?.startOffset
  if(!body?.sourceCodeLocation?.startTag || position===undefined)throw Error('Expected an explicit body in '+file)
  const nodes=[doc]
  while(nodes.length){
    const node=nodes.pop()
    if(node.nodeName==='#comment' && [marker,'/'+marker].includes(node.data.trim()))markers.push(node)
    if(node.tagName==='script'){
      const attrs=new Map(node.attrs.map(a=>[a.name,a.value]))
      if(embedScript(attrs.get('src'),attrs.has('data-store'),origin))scripts.push(node)
      if((flags.app==='vite'||flags.app==='html') && !flags.remove && attrs.get('type')==='module')checkModule(file,node,attrs.get('src'))
    }
    if(node.childNodes)nodes.push(...node.childNodes)
  }
  if(!scripts.length && !markers.length){
    if(flags.remove)throw Error('No matching installation in '+file)
    return replace(original,position,position,block)
  }
  if(scripts.length!==1 || scripts[0].parentNode!==body)throw conflict(file)
  const {startOffset,endOffset}=scripts[0].sourceCodeLocation
  const start=startOffset-before.length
  if(markers.length===2 && original.startsWith(block,start))
    return flags.remove ? replace(original,start,start+block.length) : original
  // Preserve old --html installations, which contained the exact script followed by LF.
  if(!markers.length && original.slice(startOffset,endOffset)===script){
    if(!flags.remove)return original
    if(flags.html && original[endOffset]==='\n')return replace(original,startOffset,endOffset+1)
  }
  throw conflict(file)
}

function parseLayout(file,source){
  try {
    return parse(source,{sourceType:'module',plugins:/\.tsx?$/.test(file)?['jsx','typescript']:['jsx']})
  } catch {throw Error('Cannot parse '+file+'. Keep the file unchanged and mount Niwa manually.')}
}

function renderLayout(file,program,fn){
  if(fn?.type==='Identifier'||fn?.type==='JSXIdentifier'){
    const declaration=program.body.find(n=>n.type==='FunctionDeclaration' && n.id?.name===fn.name)
    fn=declaration || program.body.flatMap(n=>n.declarations||[]).find(d=>d.id.name===fn.name)?.init
  }
  if(!['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(fn?.type))
    throw Error('Expected one local layout function in '+file)
  const returns=fn.body.type==='BlockStatement' ? fn.body.body.filter(n=>n.type==='ReturnStatement').map(n=>n.argument) : [fn.body]
  if(returns.length!==1)throw Error('Expected one layout return in '+file)
  return returns[0]
}

function rootBody(file,program,app){
  const render=fn=>renderLayout(file,program,fn)
  const layout=app==='tanstack'?tanstackDocument(file,program,render):{
    exported:program.body.find(n=>n.type==='ExportDefaultDeclaration')
  }
  const html=app==='tanstack'?layout.html:render(layout.exported?.declaration)
  const bodies=html?.type==='JSXElement' && html.openingElement.name.name==='html'
    ? html.children.filter(n=>n.type==='JSXElement' && n.openingElement.name.name==='body') : []
  if(bodies.length!==1 || !bodies[0].closingElement ||
     bodies[0].openingElement.attributes.some(a=>a.name?.name==='dangerouslySetInnerHTML'))
    throw Error('Expected one explicit <html><body> return in '+file)
  const body=bodies[0]
  return {body,exported:layout.exported,at:layout.beforeScripts?.(body)??body.closingElement.start}
}

function reactEdit(file,source,flags,origin){
  const ast=parseLayout(file,source)
  const {body,exported,at}=rootBody(file,ast.program,flags.app)
  const note='/* '+marker+' */'
  const nl=source.includes('\r\n')?'\r\n':'\n'
  const component=flags.service?'NiwaAppointments':'Niwa'
  const path=flags.service?'@niwachat/sdk/native-react':'@niwachat/sdk/react'
  const header=note+' import { '+component+' as '+alias+' } from "'+path+'";'+nl
  const mount='{'+note+'}'+snippet(origin,flags)
  const markers=ast.comments.filter(c=>c.value.trim()===marker)
  const todo=[ast.program]
  let references=0,bodies=0
  while(todo.length){
    const node=todo.pop()
    if((node.type==='Identifier'||node.type==='JSXIdentifier') && node.name===alias)references++
    if(node.type==='JSXOpeningElement'){
      if(node.name.name==='body')bodies++
      const src=node.attributes.find(a=>a.name?.name==='src')?.value
      if(embedScript(src?.value||src?.expression?.value,node.attributes.some(a=>a.name?.name==='data-store'),origin))throw conflict(file)
    }
    if(importsWidget(node,true))throw conflict(file)
    for(const value of Object.values(node)){
      if(Array.isArray(value)){for(const child of value)if(child?.type)todo.push(child)}
      else if(value?.type)todo.push(value)
    }
  }
  if(bodies!==1)throw Error('Ambiguous layout in '+file)
  function rewrite(start,tag,remove){
    let result=source
    for(const [at,text] of [[start,header],[tag,mount]].sort((a,b)=>b[0]-a[0]))
      result=replace(result,at,remove?at+text.length:at,remove?'':text)
    parseLayout(file,result)
    return result
  }
  if(!markers.length && !references){
    if(flags.remove)throw Error('No matching installation in '+file)
    return rewrite(exported.start,at,false)
  }
  const start=markers.find(c=>source.startsWith(header,c.start))?.start
  const tag=body.children.find(c=>c.type==='JSXExpressionContainer' && source.startsWith(mount,c.start))?.start
  if(markers.length!==2 || references!==2 || start===undefined || tag===undefined)throw conflict(file)
  return flags.remove?rewrite(start,tag,true):source
}

const layouts=['app','src/app'].flatMap(dir=>['tsx','jsx','js','ts'].map(ext=>dir+'/layout.'+ext))
const tanstackRoots=['src/routes/__root.tsx','src/routes/__root.jsx']
const htmlFiles={html:'index.html',vite:'index.html',sveltekit:'src/app.html',cra:'public/index.html'}
const source=file=>planFile(file,text=>text).original

// Read known project files only. Build scripts, framework config and project dependencies never run.
export function detectApp(){
  const pkg=JSON.parse(source('package.json')??'{}')
  const deps={...pkg.dependencies,...pkg.devDependencies}
  const candidates=[]
  if(layouts.some(file=>source(file)!==null))candidates.push('next')
  if(deps['@tanstack/react-start']){
    if(!tanstackRoots.some(file=>source(file)!==null))throw Error('Check the TanStack Start root route before installing Niwa.')
    candidates.push('tanstack')
  }
  if(source('index.html')!==null)candidates.push(deps.vite?'vite':'html')
  for(const [app,key] of [['sveltekit','@sveltejs/kit'],['cra','react-scripts']]){
    if(deps[key] && source(htmlFiles[app])!==null)candidates.push(app)
  }
  if(candidates.length!==1)throw Error(candidates.length?'Ambiguous project. Choose an explicit --app target.':
    'No supported application root found. Run in the storefront directory or specify --html FILE.')
  return candidates[0]
}

export function planApp(flags,origin){
  if(flags.html!==undefined && flags.app!==undefined)throw Error('Use either --app or --html')
  if(flags.app==='next' || flags.app==='tanstack'){
    const next=flags.app==='next'
    const roots=(next?layouts:tanstackRoots).map(file=>planFile(file,text=>text)).filter(record=>record.original!==null)
    if(roots.length!==1)throw Error(next?'Expected exactly one app/layout or src/app/layout file':'Expected exactly one src/routes/__root.tsx or .jsx file')
    const [record]=roots
    if(record.file.endsWith('.ts'))throw Error('Use a .tsx file for a TypeScript layout with JSX')
    return {...record,next:reactEdit(record.file,record.original,flags,origin)}
  }
  if(flags.app!==undefined && !Object.hasOwn(htmlFiles,flags.app))throw Error('Choose --app auto, next, tanstack, vite, html, sveltekit or cra')
  const file=flags.html??htmlFiles[flags.app]
  if(!/\.html?$/i.test(file))throw Error('Choose a project HTML file')
  return planFile(file,source=>{
    if(source===null)throw Error('Missing '+file)
    return htmlEdit(file,source,flags,origin)
  })
}
