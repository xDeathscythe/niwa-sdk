import test from 'node:test'
import assert from 'node:assert/strict'
import {execFile} from 'node:child_process'
import {once} from 'node:events'
import {createServer} from 'node:http'
import {hash} from 'node:crypto'
import {mkdir,mkdtemp,readFile,rename,rm,symlink,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {promisify} from 'node:util'

const bin=join(import.meta.dirname,'..','cli.js')
const output='public/.well-known/niwa-site.json'
const site='https://studio.example'
const preview=['--preview-dist','dist']
const approve=result=>{
  const entry=result.stdout.match(/--approve-snapshot ([a-f0-9]{64})/)
  assert(entry,result.stdout)
  return ['--write','--approve-snapshot',entry[1]]
}

async function project(t){
  const cwd=await mkdtemp(join(tmpdir(),'niwa-public-site-'))
  t.after(()=>rm(cwd,{recursive:true,force:true,maxRetries:3}))
  await mkdir(join(cwd,'dist'))
  const cli=(...args)=>promisify(execFile)(process.execPath,[bin,'--store','studio','--site',site,'--snapshot','public',...args],
    {cwd,windowsHide:true,timeout:30000})
  const put=(name,text)=>writeFile(join(cwd,name),text)
  const read=()=>readFile(join(cwd,output),'utf8')
  return {cwd,cli,put,read}
}

test('A JS-only build exports marked visible copy to an explicitly reviewed snapshot and removes it offline',async t=>{
  const {cwd,cli,put,read}=await project(t)
  let calls=0
  const trap=createServer((req,res)=>{calls++;res.end('private')}).listen(0,'127.0.0.1')
  await once(trap,'listening')
  t.after(()=>trap.close())
  const other='http://127.0.0.1:'+trap.address().port
  await put('dist/index.html','<!doctype html><title>private-title</title><link rel="stylesheet" href="/site.css"><div id="app"></div>'+
    '<p>private-content</p><img src="'+other+'/photo"><script type="module" src="/app.js"></script>')
  await put('dist/site.css','.invisible{display:none}.ghost{opacity:0}')
  await put('dist/app.js',"import {markup} from './render.js';document.querySelector('#app').innerHTML=markup;fetch('"+other+"/account').catch(()=>{});console.log('private-log')")
  const source=title=>"export const markup="+JSON.stringify('<main data-niwa-public="/"><h1>'+title+'</h1>'+
    '<p>Ово је   јавни опис услуге.</p><a href="/visit">Visit us</a><a href="/path?token=private-url">private-link</a>'+
    '<form><p>private-contact</p><input value="private-input"></form><aside data-niwa-private><p>private-quote</p></aside>'+
    '<p hidden>private-hidden</p><p class="invisible">private-css</p><p class="ghost">private-ghost</p>'+
    '<p aria-hidden="true">private-aria</p><p contenteditable>private-edit</p><p data-niwa>private-widget</p>'+
    '<p>private-admin@example.com</p><p>private-number 1234567890123456</p></main>')
  await put('dist/render.js',source('Studio Design'))
  const first=await cli(...preview)
  assert(!first.stdout.includes('private-'))
  assert(first.stdout.includes('Studio Design'))
  assert(!first.stdout.includes(other))
  await assert.rejects(read(),{code:'ENOENT'})
  await assert.rejects(cli(...preview,'--write'))
  await put('dist/render.js',source('Studio Revised'))
  await assert.rejects(cli(...preview,...approve(first)))
  await assert.rejects(read(),{code:'ENOENT'})
  await put('dist/render.js',source('Studio Design'))
  await cli(...preview,...approve(first))
  const file=await read()
  const {digest,...body}=JSON.parse(file)
  assert.equal(digest,hash('sha256',JSON.stringify(body)))
  assert.deepEqual(Object.keys(body),['version','store','origin','pages'])
  assert.equal(body.version,1)
  assert.equal(body.store,'studio')
  assert.equal(body.origin,site)
  assert.equal(body.pages.length,1)
  assert.equal(body.pages[0].path,'/')
  assert(body.pages[0].headings.includes('Studio Design'))
  assert(body.pages[0].text.includes('Ово је јавни опис услуге.'))
  assert(!file.includes('private-') && !file.includes(other) && !file.includes('<script'))
  await cli(...preview,'--check')
  assert.equal(calls,0)
  await put('dist/render.js',source('Studio Revised'))
  await assert.rejects(cli(...preview,'--check'))
  assert.equal(await read(),file)
  const updated=await cli(...preview)
  await cli(...preview,...approve(updated))
  const modified=await read()
  assert(JSON.parse(modified).pages[0].headings.includes('Studio Revised'))
  assert.equal(calls,0)
  const removal=await cli('--remove')
  await assert.rejects(cli('--remove',...approve(first)))
  await put(output,modified+' ')
  await assert.rejects(cli('--remove',...approve(removal)))
  await assert.rejects(cli(...preview))
  assert.equal(await read(),modified+' ')
  await put(output,modified)
  await rename(join(cwd,'dist'),join(cwd,'offline'))
  await cli('--remove',...approve(removal))
  await assert.rejects(read(),{code:'ENOENT'})
})

test('Static exports support explicit international paths and reject unmarked, hidden, redirected and noindex output',async t=>{
  const {cwd,cli,put,read}=await project(t)
  await mkdir(join(cwd,'dist','usluge'))
  await put('dist/index.html','<main data-niwa-public="/"><h1>Studio</h1><p>Creative design services for agencies.</p></main>')
  await put('dist/usluge/index.html','<article data-niwa-public="/usluge"><h1>Catalog</h1><p>Commercial design and production services.</p></article>')
  await put('dist/цена.html','<main data-niwa-public="/цена"><h1>Ценовник</h1><p>Услуге и цене на једном месту.</p></main>')
  const pages=[...preview,'--page','/','--page','/usluge','--page','/цена']
  const result=await cli(...pages)
  await cli(...pages,...approve(result))
  const file=await read()
  assert.deepEqual(JSON.parse(file).pages.map(page=>page.path),['/','/usluge',new URL('/цена',site).pathname])
  for(const html of [
    '<main><h1>private-missing</h1></main>',
    '<main data-niwa-public="/other"><h1>private-route</h1></main>',
    '<main data-niwa-public="/" hidden><h1>private-hidden</h1></main>',
    '<main data-niwa-public="/"><h1>private-multiple</h1></main><article data-niwa-public="/">Other</article>',
    '<link rel="stylesheet" href="/missing.css"><main data-niwa-public="/"><h1>private-hidden</h1></main>',
    '<main data-niwa-public="/"><h1>private-refresh</h1></main><script>document.head.innerHTML=\'<meta name="robots" content="noindex">\'</script>',
    '<meta name="robots" content="noindex"><main data-niwa-public="/"><h1>private-robots</h1></main>',
    '<main data-niwa-public="/"><h1>private-auth</h1><input type="password"></main>',
    '<main data-niwa-public="/"><h1>private-page</h1></main><script>history.replaceState(null,"","/elsewhere")</script>'
  ]){
    await put('dist/index.html',html)
    await assert.rejects(cli(...preview),e=>!e.stdout.includes('private-')&&!e.stderr.includes('private-'))
    assert.equal(await read(),file)
  }
})

test('The snapshot command stays separate from the installer server and refuses unsafe paths or unrelated files',async t=>{
  const {cwd,cli,put,read}=await project(t)
  await mkdir(join(cwd,'public','.well-known'),{recursive:true})
  await put(output,'{"owner":"private-note"}')
  for(const args of [
    [...preview,'--install-mcp','--allow-write'],[...preview,'--app','auto'],['--preview-dist','../dist'],
    [...preview,'--page','//test.example'],[...preview,'--page','/calendar?q=x'],[...preview,'--page','/x#y'],
    [...preview,'--page','/%2Ftest'],[...preview,'--page','/../secret'],[...preview,'--page','/x','--page','/x'],
    [...preview,...Array.from({length:81},(_,i)=>['--page','/p'+i]).flat()],
    ['--remove'],[...preview,'--remove'],[...preview,'--approve-snapshot','x'],preview,
  ])await assert.rejects(cli(...args),e=>!e.stdout.includes('private-note')&&!e.stderr.includes('private-note'))
  assert.equal(await read(),'{"owner":"private-note"}')
  await put(output,' '.repeat(1024*1024+1))
  await assert.rejects(cli('--remove'),/size limit/)
  await rm(join(cwd,output))
  await symlink(join(cwd,'dist'),join(cwd,'linked'),'junction')
  await put('dist/index.html','<main data-niwa-public="/"><h1>Linked build</h1></main>')
  await assert.rejects(cli('--preview-dist','linked'))
  await assert.rejects(read(),{code:'ENOENT'})
})
