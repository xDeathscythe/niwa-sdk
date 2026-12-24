import {parseExpression} from '@babel/parser'
import {planFile} from './install-files.js'

const paths={cursor:'.cursor/mcp.json',json:'.mcp.json',claude:'.mcp.json',copilot:'.mcp.json',codex:'.codex/config.toml'}
const name='niwa-marketplace'

function property(node,key){
  if(node?.type!=='ObjectExpression')throw Error('Expected an MCP configuration object')
  const matches=node.properties.filter(p=>p.key.value===key)
  if(matches.length>1)throw Error('Duplicate MCP configuration key. Existing file preserved.')
  return matches[0]
}

// Edit only the server field. Re-serializing the full JSON would rewrite formatting and large numbers.
function jsonEntry(source,config,remove){
  const text=source??'{}'
  JSON.parse(text)
  const root=parseExpression(text)
  const group=property(root,'mcpServers')
  const servers=group?.value
  const entry=group && property(servers,name)
  const field=JSON.stringify(name)+':'+JSON.stringify(config)
  const wrapped='"mcpServers":{'+field+'}'
  if(!entry){
    if(remove)throw Error('No matching Niwa server')
    const target=servers||root
    const last=target.properties.at(-1)
    const at=last?.end??target.start+1
    const insert=servers?JSON.stringify(name)+': '+JSON.stringify(config):wrapped
    return text.slice(0,at)+(last?',':'')+insert+text.slice(at)
  }
  // A bare matching URL from an earlier .mcp.json needs an explicit HTTP transport in Claude Code.
  if(config.type==='http' && entry.value.properties?.length===1 && property(entry.value,'url')?.value.value===config.url){
    if(remove)return jsonEntry(source,{url:config.url},true)
    return text.slice(0,entry.value.start)+JSON.stringify(config)+text.slice(entry.value.end)
  }
  if(property(entry.value,'url')?.value.value!==config.url || property(entry.value,'type')?.value.value!==config.type ||
      entry.value.properties.length!==Object.keys(config).length)
    throw Error('The existing Niwa entry is customized. Keep it or move it before installing.')
  if(!remove)return source
  const wrapper=text.slice(group.start,group.end)===wrapped
  const siblings=wrapper?root.properties:servers.properties
  const item=wrapper?group:entry
  const index=siblings.indexOf(item)
  const from=siblings[index-1]?.end??item.start
  const to=index===0 && siblings.length>1?siblings[1].start:item.end
  return text.slice(0,from)+text.slice(to)
}

export function mcpEntry(mcp,origin){
  const url=origin+'/mcp'
  return mcp==='cursor'?{url}:{type:'http',url}
}

export function planMcp({mcp,remove},origin){
  if(!Object.hasOwn(paths,mcp))throw Error('Choose --mcp cursor, codex, claude, copilot or json')
  const entry=mcpEntry(mcp,origin)
  return planFile(paths[mcp],original=>{
    if(mcp!=='codex')return jsonEntry(original,entry,remove)
    const block='[mcp_servers.'+name+']\nurl = '+JSON.stringify(entry.url)+'\n'
    if(original && original!==block)
      throw Error('Existing Codex configuration preserved. Use the Niwa plugin or review this entry manually:\n'+block)
    if(remove&&original!==block)throw Error('No matching Codex configuration')
    return remove?'':block
  })
}
