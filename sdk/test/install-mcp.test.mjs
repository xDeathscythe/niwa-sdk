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
