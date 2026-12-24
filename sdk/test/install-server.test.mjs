import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {mkdtemp,readFile,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'

test('Installation MCP fixes project and merchant at launch, redacts sources and requires a fresh preview to write',async t=>{
  const cwd=await mkdtemp(join(tmpdir(),'niwa-installer-'))
  const entry=join(cwd,'index.html'),config=join(cwd,'.mcp.json')
  const html='<body>private-source</body>'
  const mcp='{"mcpServers":{"other":{"env":{"KEY":"private-key"}}}}'
  await writeFile(entry,html)
  await writeFile(config,mcp)
  let valid=true
  const service=createServer((req,res)=>{
    assert.equal(req.method,'GET')
    assert.equal(req.headers.authorization,undefined)
    assert.equal(req.url,'/api/stores/atelier')
    if(!valid)return res.writeHead(403).end('{"error":"private-error"}')
    res.end(JSON.stringify({store:{id:'atelier',name:'private-name'},products:[]}))
  })
  await new Promise(resolve=>service.listen(0,'127.0.0.1',resolve))
  t.after(()=>service.close())
  const base='http://127.0.0.1:'+service.address().port
  const connect=async allow=>{
    const args=[fileURLToPath(new URL('../cli.js',import.meta.url)),'--install-mcp','--base',base,
      '--store','atelier','--app','auto','--mcp','claude']
    if(allow)args.push('--allow-write')
    const cli=new Client({name:'installer-fixture',version:'1.0.0'})
    const transport=new StdioClientTransport({command:process.execPath,cwd,args,stderr:'pipe'})
    let errors=''
    transport.stderr.on('data',d=>{errors+=d})
    t.after(async()=>{await cli.close();assert(!errors.includes('private-'))})
    await cli.connect(transport)
    const call=async (name,args={})=>{
      const result=await cli.callTool({name,arguments:args})
      assert(!JSON.stringify(result).includes('private-'))
      return result
    }
    return {call,names:(await cli.listTools()).tools.map(t=>t.name)}
  }
  const readonly=await connect(false)
  assert.deepEqual(readonly.names,['preview_installation'])
  const {structuredContent:status}=await readonly.call('preview_installation')
  assert.equal(status.installed,false)
  assert.equal(status.previewId,undefined)
  assert.equal(status.app,'html')
  assert.equal(status.store,'atelier')
  assert.equal(await readFile(entry,'utf8'),html)
  assert.equal(await readFile(config,'utf8'),mcp)
  const {call,names}=await connect(true)
  assert(names.includes('apply_installation'))
  const preview=async (args={})=>(await call('preview_installation',args)).structuredContent
  const apply=previewId=>call('apply_installation',{previewId})
  for(const override of [{store:'different'},{base:'https://other.example'},{html:'../index.html'},{write:true}]){
    assert.equal((await call('preview_installation',override)).isError,true)
  }
  valid=false
  assert.equal((await call('preview_installation')).isError,true)
  valid=true
  const stale=await preview()
  await writeFile(config,mcp+'\n')
  assert.equal((await apply(stale.previewId)).isError,true)
  assert.equal(await readFile(entry,'utf8'),html)
  await writeFile(config,mcp)
  assert.equal((await apply(stale.previewId)).isError,true)
  const first=await preview(),next=await preview()
  assert.equal((await apply(first.previewId)).isError,true)
  const results=await Promise.all([apply(next.previewId),apply(next.previewId)])
  assert.equal(results.filter(r=>r.isError).length,1)
  assert((await readFile(entry,'utf8')).includes(base+'/embed.js'))
  assert.equal(JSON.parse(await readFile(config,'utf8')).mcpServers['niwa-marketplace'].type,'http')
  const checked=await preview()
  assert.equal(checked.installed,true)
  assert.equal(checked.previewId,undefined)
  valid=false
  const removal=await preview({remove:true})
  assert.equal((await apply(removal.previewId)).isError,undefined)
  assert.equal(await readFile(entry,'utf8'),html)
  assert.equal(await readFile(config,'utf8'),mcp)
})
