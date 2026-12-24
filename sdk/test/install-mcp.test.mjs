import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {mkdtemp,mkdir,writeFile,readFile,readdir} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {promisify} from 'node:util'
import {execFile} from 'node:child_process'
import {createNiwa} from '../index.js'

test('Coding-agent installer previews project edits, merges Cursor, protects existing configuration and supports rollback',async t=>{
  const cwd=await mkdtemp(join(tmpdir(),'niwa-mcp-'))
  const server=createServer(async(req,res)=>{
    if(req.url==='/api/stores/test/ask'){
      let raw=''
      for await(const part of req)raw+=part
      res.end(JSON.stringify(JSON.parse(raw)))
    }else res.end(JSON.stringify({store:{id:'test',name:'Fixture'},products:[]}))
  })
  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  t.after(()=>server.close())
  const base='http://127.0.0.1:'+server.address().port
  const cli=(kind,...args)=>promisify(execFile)(process.execPath,[fileURLToPath(new URL('../cli.js',import.meta.url)),'--base',base,'--store','test','--mcp',kind,...args],{cwd})
  await cli('cursor')
  assert.deepEqual(await readdir(cwd),[])
  await mkdir(join(cwd,'.cursor'))
  const path=join(cwd,'.cursor/mcp.json')
  const existing={mcpServers:{other:{command:'demo'}},keep:true}
  await writeFile(path,JSON.stringify(existing))
  await cli('cursor','--write')
  await cli('cursor','--write')
  assert.deepEqual(JSON.parse(await readFile(path,'utf8')).mcpServers, {...existing.mcpServers,'niwa-marketplace':{url:base+'/mcp'}})
  await cli('cursor','--remove','--write')
  assert.deepEqual(JSON.parse(await readFile(path,'utf8')),existing)
  await cli('codex','--write')
  const config=join(cwd,'.codex/config.toml')
  assert.equal(await readFile(config,'utf8'),'[mcp_servers.niwa-marketplace]\nurl = "'+base+'/mcp"\n')
  await cli('codex','--write','--remove')
  await writeFile(config,'model = "local"\n')
  await assert.rejects(cli('codex','--write'))
  assert.equal(await readFile(config,'utf8'),'model = "local"\n')
  await cli('json','--write')
  const shared=join(cwd,'.mcp.json')
  const legacy='{"mcpServers":{"other":{"command":"demo"},"niwa-marketplace":{"url":"'+base+'/mcp"}}}'
  await writeFile(shared,legacy)
  await cli('claude')
  assert.equal(await readFile(shared,'utf8'),legacy)
  await cli('claude','--write')
  await cli('copilot','--check')
  assert.deepEqual(JSON.parse(await readFile(shared,'utf8')).mcpServers,{
    other:{command:'demo'},'niwa-marketplace':{type:'http',url:base+'/mcp'}})
  await writeFile(shared,legacy.replace('"url":','"headers":{},"url":'))
  await assert.rejects(cli('claude','--write'),/customized/)
  await writeFile(join(cwd,'.mcp.json'),'{"mcpServers":{"niwa-marketplace":{"url":"custom"}}}')
  await assert.rejects(cli('json','--write'))
  const input={productIds:['cup'],question:'Precio?'}
  assert.deepEqual(await createNiwa({store:'test',base}).askMerchant({...input,secret:'ignored'}),input)
})

test('Domain proof installer checks the owner file, site and catalog before writing, then removes only its own file',async t=>{
  const cwd=await mkdtemp(join(tmpdir(),'niwa-domain-'))
  const site='https://studio.example'
  let registered=site
  const server=createServer((req,res)=>res.end(JSON.stringify({store:{id:'studio',name:'Studio',url:registered,marketplace:false},products:[]})))
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  t.after(()=>server.close())
  const origin='http://127.0.0.1:'+server.address().port
  const cli=(...args)=>promisify(execFile)(process.execPath,[fileURLToPath(new URL('../cli.js',import.meta.url)),
    '--base',origin,'--store','studio','--site',site,'--verify-domain',...args],{cwd})
  const source=join(cwd,'niwa-verification.json'),dest=join(cwd,'public/.well-known/niwa-verification.json')
  const value={niwa:'R'.repeat(43),store:'studio',origin:site}
  await assert.rejects(cli('public','--write'))
  for(const patch of [{store:'other'},{origin:'https://other.example'},{extra:true},{niwa:0}]){
    await writeFile(source,JSON.stringify({...value,...patch}))
    await assert.rejects(cli('public','--write'))
  }
  await writeFile(source,JSON.stringify(value))
  await assert.rejects(cli('../outside','--write'))
  registered='https://another.example'
  await assert.rejects(cli('public','--mcp','json','--write'))
  registered=site
  const {stdout}=await cli('public')
  assert(!stdout.includes(value.niwa))
  assert.deepEqual(await readdir(cwd),['niwa-verification.json'])
  await cli('public','--write')
  await cli('public','--write')
  assert.deepEqual(JSON.parse(await readFile(dest,'utf8')),value)
  const saved=await readFile(dest)
  await writeFile(dest,'{}')
  await assert.rejects(cli('public','--remove','--write'))
  assert.equal(await readFile(dest,'utf8'),'{}')
  await writeFile(dest,saved)
  server.close()
  await cli('public','--remove','--write')
  assert.deepEqual(await readdir(join(cwd,'public/.well-known')),[])
})
