import test from 'node:test'
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {createServer} from 'node:http'
import {dirname,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {mkdir,mkdtemp,readFile,readdir,rm,symlink,writeFile} from 'node:fs/promises'
import {routeFile,startDeps,startDocument as rootDocument} from './tanstack-fixture.mjs'

const data=fileURLToPath(new URL('../.data/',import.meta.url))
const bin=fileURLToPath(new URL('../cli.js',import.meta.url))
async function workspace(t) {
  await mkdir(data,{recursive:true})
  const root=await mkdtemp(join(data,'install-app-')),cwd=join(root,'project')
  await mkdir(cwd)
  const api=createServer((req,res)=>{
    const profile={merchant:{id:'studio',origin:site},marketplace:base+'/mcp',search:{name:'search_products',arguments:{storeId:'studio'}}}
    const service={id:'intro',storeId:'studio',kind:'service',source:'native',stock:1,durationMinutes:15}
    res.end(JSON.stringify(req.url==='/api/stores/studio'?{store:{id:'studio',name:'Test Store',marketplace:true,url:site},products:[service]}:profile))
  })
  const site='http://localhost:5000'
  await new Promise(done=>api.listen(0,'127.0.0.1',done))
  const base='http://127.0.0.1:'+api.address().port
  t.after(()=>{api.close();return rm(root,{recursive:true,force:true,maxRetries:3})})
  const cli=(...args)=>promisify(execFile)(process.execPath,[bin,'--store','studio','--base',base,...args],{cwd})
  const put=async (file,src)=>{await mkdir(dirname(join(cwd,file)),{recursive:true});await writeFile(join(cwd,file),src)}
  const get=file=>readFile(join(cwd,file),'utf8')
  return {cwd,root,base,cli,put,get,api,site}
}

for(const [file,source] of [
  ['app/layout.js',"'use client'\nimport './side-effects'\nexport default function Root({children}){ return (<html><body data-tag={'</body>'}>{children}</body></html>) }\n"],
  ['src/app/layout.jsx','const Layout = ({children}) => <html><body>{children}</body></html>; export default Layout;'],
  ['src/app/layout.tsx','import type {ReactNode} from "react"\r\nexport default function Layout({children}:{children:ReactNode}){return <html><body>{children}</body></html>}\r\n'],
  ['index.html','<!DOCTYPE html><html><body><div id="root">你好</div><script type="module" src="/src/main.tsx"></script></body></html><!-- </body> -->']
])test('safe install, rerun and offline removal for '+file,async t=>{
  const {cli,put,get,site,api,cwd}=await workspace(t)
  await put(file,source)
  const cursor='.cursor/mcp.json'
  const config='{"mcpServers":{"other":{"args":["keep"]}},"large":123456789012345678901}\n'
  await put(cursor,config)
  const options=['--app',file==='index.html'?'vite':'next','--discovery','public','--site',site,'--mcp','cursor']
  assert.match((await cli(...options)).stdout,/Dry run/)
  assert.equal(await get(file),source)
  assert.equal(await get(cursor),config)
  await cli(...options,'--write')
  const installed=await get(file)
  assert.match(installed,/niwa-sdk/)
  assert.ok(installed.includes('studio'))
  await cli(...options,'--write')
  assert.equal(await get(file),installed)
  await put(file,installed+'\n')
  await new Promise(done=>api.close(done))
  await cli(...options,'--remove','--write')
  assert.equal(await get(file),source+'\n')
  assert.equal(await get(cursor),config)
  assert.deepEqual(await readdir(join(cwd,'public/.well-known')),[])
})

test('reject traversal, linked parent paths and ambiguous Next roots before writing',async t=>{
  const {cwd,cli,put,get}=await workspace(t)
  const html='<body>untouched</body>'
  await put('../outside.html',html)
  await put('index.html',html)
  await put('../other/index.html',html)
  await symlink(join(cwd,'../other'),join(cwd,'linked'),'junction')
  for(const file of ['../outside.html',join(cwd,'../outside.html'),'linked/index.html','linked/../index.html']){
    await assert.rejects(cli('--html',file,'--write'),/inside the current project|linked path/)
  }
  assert.equal(await get('../outside.html'),html)
  assert.equal(await get('../other/index.html'),html)
  await assert.rejects(cli('--app','html','--html','index.html','--write'))
  await assert.rejects(cli('--app','html','--app','vite','--write'))
  assert.equal(await get('index.html'),html)
  const layout='export default function Root(){return <html><body>shop</body></html>}'
  await put('app/layout.jsx',layout)
  await put('src/app/layout.tsx',layout)
  await assert.rejects(cli('--app','next','--write'),/exactly one/)
  assert.equal(await get('app/layout.jsx'),layout)
})

test('customized components, executable project files and malformed layouts never trigger partial writes',async t=>{
  const {cli,put,get,cwd}=await workspace(t)
  const path='app/layout.tsx'
  await put('node_modules/typescript/index.js','throw Error("project code executed")')
  await put('next.config.mjs','throw Error("config executed")')
  const cmd=(...args)=>cli('--app','next','--mcp','json','--write',...args)
  for(const code of [
    'export default function Layout(){ return <html><body/><body/></html> }',
    'const NiwaStorefront = 3; export default () => <html><body></body></html>',
    'import { Niwa as Existing } from "niwa-ai/react";export default () => <html><body><Existing /></body></html>',
    'export default () => <html><body dangerouslySetInnerHTML={{__html:""}}></body></html>',
    'export default function Broken(){return <html><body>'
  ]){
    await put(path,code)
    await assert.rejects(cmd())
    assert.equal(await get(path),code)
    assert.ok(!(await readdir(cwd)).includes('.mcp.json'))
  }
  await put(path,'export default () => <html><body>Original</body></html>')
  await cmd()
  const original=await get(path)
  const config=await get('.mcp.json')
  const custom=original.replace('store="studio"','store="another"')
  await put(path,custom)
  await assert.rejects(cmd(),/preserved/)
  await assert.rejects(cmd('--remove'),/preserved/)
  assert.equal(await get(path),custom)
  assert.equal(await get('.mcp.json'),config)
  await put(path,original)
  await put('.mcp.json','{"mcpServers":{"niwa-marketplace":{"url":"custom"}}}')
  await assert.rejects(cmd('--remove'),/customized/)
  assert.equal(await get(path),original)
})

test('HTML parser preserves inline code, recognizes custom embeds and rejects duplicate document bodies',async t=>{
  const {put,get,cli,base}=await workspace(t)
  for (const source of [
    '<body></body><body></body>',
    '<body><script data-store="another" src="'+base+'/embed.js"></script></body>',
    '<body><!-- niwa-sdk -->custom</body>'
  ]){
    await put('index.html',source)
    await assert.rejects(cli('--app','html','--write'))
    assert.equal(await get('index.html'),source)
  }
  const source='<BODY><script>const text="</body>";</script><div>Demo</div></BODY><!-- </BODY> -->'
  await put('index.html',source)
  await cli('--app','html','--write')
  assert.ok((await get('index.html')).includes('</div><!-- niwa-sdk -->'))
  await cli('--app','html','--remove','--write')
  assert.equal(await get('index.html'),source)
})

test('Vite skips a project that already mounts Niwa in its direct module',async t=>{
  const {put,get,cli}=await workspace(t)
  const html='<html><body><script type="module" src="/src/main.tsx"></script></body></html>'
  await put('index.html',html)
  // The current name and the two former ones.
  for(const name of ['niwa-ai','@niwachat/sdk','@niwa/sdk']){
    await put('src/main.tsx','import {Niwa as Assistant} from "'+name+'/react"; export default ()=><Assistant/>')
    await assert.rejects(cli('--app','vite','--write'),/preserved/,name)
    assert.equal(await get('index.html'),html)
  }
})

const startPackage=JSON.stringify({dependencies:startDeps})
const startDocument=rootDocument()

test('TanStack Start installs before Scripts in a local shell and restores a typed, aliased context route',async t=>{
  const {cli,put,get}=await workspace(t)
  const source=[
    "import {createRootRouteWithContext as root, Scripts as Runtime, Outlet} from '@tanstack/react-router'",
    "export const Route=root<{user:string}>()({component:Outlet,shellComponent:Shell})",
    "function Shell({children}:{children:React.ReactNode}){return <html><body>{children}<Runtime /></body></html>}"
  ].join('\n')
  await put(routeFile,source)
  await put('package.json',startPackage)
  await cli('--app','tanstack','--write')
  const result=await get(routeFile)
  assert.ok(result.includes('store="studio" /><Runtime />'))
  assert.ok(result.includes('import { Niwa as NiwaStorefront }'))
  await cli('--app','auto','--check')
  await cli('--app','auto','--remove','--write')
  assert.equal(await get(routeFile),source)
})

test('Dynamic, ambiguous and customized TanStack routes leave the app and client settings unchanged',async t=>{
  const {cli,put,get,cwd}=await workspace(t)
  await put('package.json',startPackage)
  const install=()=>cli('--app','auto','--mcp','cursor','--write')
  for(const source of [
    startDocument.replace('@tanstack/react-router','./local'),
    startDocument.replace('component:Root','...options,component:Root'),
    startDocument.replace('component:Root','component:getRoot()'),
    startDocument.replace('<Scripts />',''),
    startDocument.replace('<Scripts />','<Scripts /><Scripts />'),
    startDocument.replace('<Scripts />','<script data-store="other" src="https://hub.example/embed.js"/><Scripts />'),
    "import {Niwa} from 'niwa-ai/react'\n"+startDocument
  ]){
    await put(routeFile,source)
    await assert.rejects(install())
    assert.equal(await get(routeFile),source)
  }
  await put('index.html','<html><body>Preserve</body></html>')
  await put(routeFile,startDocument)
  await assert.rejects(install(),/ambiguous/i)
  await put('src/routes/__root.jsx',startDocument)
  await assert.rejects(cli('--app','tanstack','--write'),/exactly one/)
  assert.equal(await get(routeFile),startDocument)
  assert.ok(!(await readdir(cwd)).includes('.cursor'))
})

for(const [kind,file,packages] of [
  ['next','app/layout.tsx',{next:'16'}],
  ['tanstack',routeFile,startDeps],
  ['vite','index.html',{vite:'8',vue:'3'}],
  ['html','index.html',{}],
  ['sveltekit','src/app.html',{'@sveltejs/kit':'2',vite:'8'}],
  ['cra','public/index.html',{'react-scripts':'5'}]
])test('Automatic '+kind+' installation handles a native service, verification and offline rollback', async t=>{
  const {cli,put,get,api,base}=await workspace(t)
  const source=kind==='next'?'export default ()=><html><body>Demo</body></html>':
    kind==='tanstack'?startDocument:
    kind==='sveltekit'?'<!doctype html><html><head>%sveltekit.head%</head><body><div style="display:contents">%sveltekit.body%</div></body></html>':
    '<!doctype html><html><body><main>Demo</main></body></html>'
  await put(file,source)
  await put('package.json',JSON.stringify({devDependencies:packages}))
  await put('vite.config.mjs','throw Error("Do not run")')
  const options=['--app','auto','--mcp','claude','--service','intro']
  await assert.rejects(cli(...options,'--check'),/missing/i)
  assert.equal(await get(file),source)
  const {stdout}=await cli(...options)
  assert.ok(stdout.includes('Detected '+kind))
  assert.equal(await get(file),source)
  await cli(...options,'--write')
  const changed=await get(file)
  const react=kind==='next'||kind==='tanstack'
  assert.ok(changed.includes(react?'NiwaAppointments':'native-embed.js'))
  assert.ok(changed.includes(react?'serviceId="intro"':'data-service="intro"'))
  assert.ok(!changed.includes('analyticsConsent')&&!changed.includes('analytics-consent'))
  const config=JSON.parse(await get('.mcp.json'))
  assert.deepEqual(config.mcpServers['niwa-marketplace'],{type:'http',url:base+'/mcp'})
  await cli(...options,'--check')
  await cli(...options,'--write')
  assert.equal(changed,await get(file))
  await assert.rejects(cli('--app','auto','--write'),/preserved/)
  await new Promise(done=>api.close(done))
  await cli(...options,'--remove','--write')
  assert.equal(await get(file),source)
})

test('Auto never guesses between projects or overwrites existing appointment widgets',async t=>{
  const {cli,put,get,cwd}=await workspace(t)
  const index='<body>Shop</body>'
  await put('index.html',index)
  for(const service of ['unknown','"onclick="','../intro','']){
    await assert.rejects(cli('--service',service,'--app','auto','--mcp','claude','--write'))
    assert.equal(await get('index.html'),index)
    assert.ok(!(await readdir(cwd)).includes('.mcp.json'))
  }
  await put('index.html','<body><script type="module" src="/main.ts"></script></body>')
  await put('main.ts','import {mountNativeVisitor} from "niwa-ai/native-visitor"')
  await assert.rejects(cli('--app','auto','--write'),/preserved/)
  await put('package.json','{"dependencies":{"vite":"8"}}')
  await assert.rejects(cli('--app','auto','--write'),/preserved/)
  await put('index.html',index)
  await put('src/app/layout.jsx','export default ()=><html><body /></html>')
  await assert.rejects(cli('--app','auto','--write'),/ambiguous/i)
  assert.equal(await get('index.html'),index)
})
