import {randomUUID} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js'
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import {z} from 'zod'
import pkg from './package.json' with {type:'json'}
import {planInstallation} from './install-plan.js'
import {commit} from './install-files.js'

const success=data=>({content:[{type:'text',text:JSON.stringify(data)}],structuredContent:data})
const fail=text=>({content:[{type:'text',text}],isError:true})

// The launcher fixes the working directory, store and origin. No tool accepts a path, URL or source code.
export async function serve(flags){
  const server=new McpServer({name:'niwa-installer',version:pkg.version})
  const options={app:'auto',...flags}
  const writable=flags['allow-write']===true
  let pending,generation=0
  server.registerTool('preview_installation',{
    description:'Check this project and its public catalog. Preview the exact storefront and client changes. Use remove only to undo generated code.',
    inputSchema:z.strictObject({remove:z.boolean().optional()}),
    annotations:{readOnlyHint:true,openWorldHint:true}
  },async({remove=false})=>{
    const current=++generation
    pending=undefined
    try {
      const {edits,origin,app,mount,count}=await planInstallation({...options,remove})
      if(current!==generation)return fail('A newer preview was requested.')
      commit(edits,false,()=>{})
      const files=edits.map(({file,next,original})=>({file,action:next===original?'unchanged':
        next===null?'delete':original===null?'create':'update'}))
      const changed=files.some(f=>f.action!=='unchanged')
      if(writable && changed)pending={id:randomUUID(),expires:Date.now()+300000,edits,remove}
      return success({app,origin,store:flags.store,count,mount,client:flags.mcp,remove,files,
        installed:remove || !changed,previewId:pending?.id})
    }catch{
      // Never echo parser, filesystem or remote error details into the conversation.
      return fail('Cannot prepare the installation. Check project layout, existing edits and catalog access with the local Niwa CLI.')
    }
  })
  if(writable)server.registerTool('apply_installation',{
    description:'Apply a single reviewed Niwa preview after the project owner approves it. The preview expires after five minutes.',
    inputSchema:z.strictObject({previewId:z.uuid()}),
    annotations:{readOnlyHint:false,destructiveHint:true,openWorldHint:true}
  },async({previewId})=>{
    if(!pending || pending.id!==previewId || pending.expires<=Date.now())return fail('Request a new preview.')
    const plan=pending,current=generation
    pending=undefined
    try{
      const {edits}=await planInstallation({...options,remove:plan.remove})
      if(generation!==current || plan.expires<=Date.now() || !isDeepStrictEqual(edits,plan.edits))
        return fail('The project or preview changed. Review a new preview.')
      commit(edits,true,()=>{})
      return success({installed:!plan.remove,files:edits.map(edit=>edit.file)})
    }catch{return fail('Check the project and catalog before requesting a new preview.')}
  })
  await server.connect(new StdioServerTransport())
}
