import assert from 'node:assert/strict'
import {execFileSync,spawnSync} from 'node:child_process'
import {existsSync,mkdtempSync,readFileSync,readdirSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import test,{after} from 'node:test'
import {create,platforms} from '../create.js'

const root=mkdtempSync(join(tmpdir(),'niwa-create-'))
after(()=>rmSync(root,{recursive:true,force:true}))
const walk=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(dir,e.name)):[join(dir,e.name)])
const cli=(...args)=>spawnSync(process.execPath,[fileURLToPath(new URL('../cli.js',import.meta.url)),'create',...args],{cwd:root,encoding:'utf8'})

for(const [name,{title}] of Object.entries(platforms))test(title+' gets a complete project',()=>{
  const dir=create(join(root,name),{framework:name})
  const kit=JSON.parse(readFileSync(join(dir,'kit.json'),'utf8'))
  const pack=JSON.parse(readFileSync(join(dir,'package.json'),'utf8'))
  for(const [key,path] of Object.entries(kit.paths))assert.ok(existsSync(join(dir,path)),name+': '+key+' '+path)
  for(const path of Object.values(kit.trim??{}).flat())assert.ok(existsSync(join(dir,path)),name+' trims a missing file: '+path)
  for(const script of ['dev','build','start','types','check','test','setup','content','language','trim','browser'])assert.ok(pack.scripts[script],name+' has no '+script)
  for(const [dep,version] of Object.entries({...pack.dependencies,...pack.devDependencies}))assert.match(version,/^\d+\.\d+\.\d+/,dep)
  for(const file of ['.gitignore','.env.example','.mcp.json','.github/workflows/check.yml','AGENTS.md','CLAUDE.md','README.md','sanity/seed/content.ndjson'])assert.ok(existsSync(join(dir,file)),name+' has no '+file)
  const files=walk(dir)
  assert.deepEqual(files.filter(file=>/[\\/]dot-/.test(file)),[])
  assert.equal(existsSync(join(dir,'.env')),false)
  // Every skill is in the table of the guide, and no placeholder is left.
  const guide=readFileSync(join(dir,'AGENTS.md'),'utf8')
  for(const skill of readdirSync(join(dir,'.claude/skills'))){
    const text=readFileSync(join(dir,'.claude/skills',skill,'SKILL.md'),'utf8')
    assert.ok(guide.includes('`'+skill+'`'),name+': '+skill+' is not in AGENTS.md')
    assert.match(text,new RegExp('^---\\r?\\nname: '+skill+'\\r?\\ndescription: .{40,}'),skill)
    assert.doesNotMatch(text,/\{\{\w+\}\}/,skill)
  }
  assert.doesNotMatch(guide,/\{\{\w+\}\}|<!-- framework -->/)
  assert.ok(files.reduce((sum,file)=>sum+statSync(file).size,0)<3e6)
})

test('a store turns the chat on',()=>{
  const dir=create(join(root,'shop'),{framework:'next',store:'demo',base:'https://hub.example'})
  assert.equal(readFileSync(join(dir,'.env'),'utf8'),'NIWA_STORE=demo\nNIWA_BASE=https://hub.example\n')
  for(const wrong of [{store:'Not Valid'},{store:'demo',base:'http://hub.example'}])
    assert.throws(()=>create(join(root,'wrong'),{framework:'next',...wrong}))
  assert.equal(existsSync(join(root,'wrong')),false)
})

test('the command explains itself and keeps existing files',()=>{
  assert.equal(cli().status,1)
  assert.match(cli('--help').stdout,/--framework .*next/)
  assert.match(cli('site','--framework','cobol').stderr,/Choose --framework .*astro/)
  assert.match(cli('site').stderr,/Choose --framework/)
  const made=cli('My New Site','--framework','astro')
  assert.equal(made.status,0,made.stderr)
  assert.equal(JSON.parse(readFileSync(join(root,'My New Site/package.json'),'utf8')).name,'my-new-site')
  writeFileSync(join(root,'My New Site/note.txt'),'mine')
  assert.match(cli('My New Site','--framework','next').stderr,/already has files/)
  assert.equal(readFileSync(join(root,'My New Site/note.txt'),'utf8'),'mine')
})

test('the package carries every file of the kit',()=>{
  const client=fileURLToPath(new URL('../',import.meta.url))
  const npm=process.env.npm_execpath||join(process.execPath,'../node_modules/npm/bin/npm-cli.js')
  const [pack]=JSON.parse(execFileSync(process.execPath,[npm,'pack','--dry-run','--json','--ignore-scripts'],{cwd:client,encoding:'utf8',stdio:['ignore','pipe','ignore']}))
  const packed=new Set(pack.files.map(file=>file.path))
  const missing=walk(join(client,'kit')).map(file=>file.slice(client.length).replaceAll('\\','/')).filter(file=>!packed.has(file))
  assert.deepEqual(missing,[])
  assert.ok(packed.has('create.js'))
  assert.equal([...packed].some(file=>file.startsWith('test/')),false)
})
