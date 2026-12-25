#!/usr/bin/env node
import {parseArgs} from 'node:util'
import {mcpEntry} from './install-mcp.js'
import {planInstallation} from './install-plan.js'
import {commit} from './install-files.js'

async function run(){
  if(process.argv[2]==='create')return (await import('./create.js')).run(process.argv.slice(3))
  if(process.argv[2]==='chatgpt')return (await import('./chatgpt.js')).run(process.argv.slice(3))
  const {values:flags,tokens}=parseArgs({tokens:true,options:{
    store:{type:'string'},base:{type:'string',default:'http://127.0.0.1:4317'},
    discovery:{type:'string'},site:{type:'string'},app:{type:'string'},
    snapshot:{type:'string'},'preview-dist':{type:'string'},page:{type:'string',multiple:true},'approve-snapshot':{type:'string'},
    service:{type:'string'},check:{type:'boolean'},'install-mcp':{type:'boolean'},'allow-write':{type:'boolean'},
    mcp:{type:'string'},html:{type:'string'},write:{type:'boolean'},remove:{type:'boolean'},help:{type:'boolean'}
  }})
  if(flags.help || !flags.store){
    console.log((await import('./create.js')).usage)
    console.log('niwa chatgpt --help   (use your ChatGPT plan in Niwa)')
    console.log('niwa --store ID [--base ORIGIN] [--app auto|next|tanstack|vite|html|sveltekit|cra | --html FILE] [--service ID] [--mcp cursor|codex|claude|copilot|json] [--discovery PUBLIC_DIR] [--site STOREFRONT_ORIGIN] [--check | --remove] [--write]')
    console.log('niwa --install-mcp --store ID --base ORIGIN --app auto [--service ID] [--mcp CLIENT] [--allow-write]')
    console.log('niwa --store ID --site HTTPS_ORIGIN --snapshot PUBLIC_DIR (--preview-dist BUILD_DIR [--page /path ...] | --remove) [--check | --write --approve-snapshot REVIEW_ID]')
    if(!flags.help)process.exitCode=1
    return
  }
  const options=tokens.filter(t=>t.kind==='option' && t.name!=='page').map(t=>t.name)
  if(new Set(options).size!==options.length)throw Error('Use each CLI option once')
  if(flags.page || options.some(key=>['snapshot','preview-dist','approve-snapshot'].includes(key))){
    const {snapshot}=await import('./install-snapshot.js')
    return snapshot(flags,options)
  }
  if(flags['install-mcp']){
    if(flags.write || flags.remove || flags.check || flags.html!==undefined || flags.site!==undefined ||
      flags.discovery!==undefined)
      throw Error('Choose a standard --app and optional --mcp for the installation server')
    const {serve}=await import('./install-server.js').catch(error=>{
      if(error.code==='ERR_MODULE_NOT_FOUND')throw Error('Install @modelcontextprotocol/sdk@1 and zod@4 to start the local installation server')
      throw error
    })
    return serve(flags)
  }
  if(flags['allow-write'])throw Error('Use --allow-write only with --install-mcp')
  if(flags.check && (flags.write || flags.remove))throw Error('Use --check without --write or --remove')
  const {origin,edits,app,mount,name,count}=await planInstallation(flags)
  if(flags.app==='auto')console.log('Detected '+app)
  for(const edit of edits)if(edit.profile)console.log('Merchant profile '+edit.profile)
  if(!flags.remove){
    console.log('Connected to '+name+' ('+count+' listings)')
    console.log(mount)
    console.log(JSON.stringify({mcpServers:{'niwa-marketplace':mcpEntry(flags.mcp,origin)}},null,2))
  }
  if(flags.check && !edits.length)throw Error('Specify what to check with --app, --html, --mcp or --discovery')
  if(flags.check && edits.some(e=>e.original!==e.next))throw Error('Installation missing. Preview the changes without --check.')
  commit(edits,flags.write)
}

run().catch(error=>{
  // Parser errors can contain the original source or an MCP credential.
  console.error(error instanceof SyntaxError?'Invalid configuration. The existing file is preserved.':error.message)
  process.exitCode=1
})
