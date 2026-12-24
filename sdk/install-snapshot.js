import {hash} from 'node:crypto'
import {isIP} from 'node:net'
import {isAbsolute,join} from 'node:path'
import {commit,planFile} from './install-files.js'
import {sitePath} from './site-extract.js'

const limit=128*1024
const digest=value=>hash('sha256',JSON.stringify(value))
function encode(store,origin,pages){
  const body={version:1,store,origin,pages}
  return JSON.stringify({...body,digest:digest(body)})+'\n'
}

function directory(value){
  const dir=value?.replace(/^\.[\\/]/,'')
  return dir && !isAbsolute(dir) && !dir.split(/[\\/]/).some(p=>p.startsWith('.') || /[:\p{Cc}]/u.test(p))
}

function route(value,origin){
  const path=sitePath(value,origin)
  if(!path || !value.startsWith('/') || value.includes('//') || decodeURIComponent(value)!==decodeURIComponent(path) ||
     new URL(decodeURIComponent(path),origin).pathname!==path)
    throw Error('Choose a public page path without a query, fragment or relative segments')
  return path
}

// A snapshot belongs to one project, website and public store. Never adopt hand-edited JSON.
export async function snapshot(flags,options){
  const {store,site:origin,remove,write,check}=flags
  const source=flags['preview-dist'],approval=flags['approve-snapshot']
  const url=URL.parse(origin)
  if(!directory(flags.snapshot) || options.some(k=>!['store','site','snapshot','preview-dist','approve-snapshot','check','remove','write'].includes(k)) ||
      (remove?source!==undefined||flags.page:!directory(source)))
    throw Error('Use --snapshot PUBLIC_DIR with --preview-dist BUILD_DIR or --remove, separately from other installation modes')
  if(!/^[a-z0-9][a-z0-9_-]{0,62}$/.test(store) || url?.protocol!=='https:' || url.origin!==origin || url.port ||
      !url.hostname.includes('.') || isIP(url.hostname) || /\.(?:localhost|local|internal|lan|home|home\.arpa|onion|alt)$/.test(url.hostname))
    throw Error('Use a public store ID and the registered HTTPS website origin')
  if((check && (write||remove)) || !!write!==(approval!==undefined))
    throw Error('Run a preview first. Only use --write with --approve-snapshot REVIEW_ID')
  const paths=(flags.page??['/']).map(value=>route(value,origin))
  if(paths.length>8 || new Set(paths).size!==paths.length)throw Error('Choose up to eight distinct page paths')
  const file=join(flags.snapshot,'.well-known','niwa-site.json')
  const edit=planFile(file,original=>{
    if(original===null){
      if(remove || check)throw Error('No matching public website snapshot')
      return null
    }
    const pages=JSON.parse(original)?.pages
    if(!Array.isArray(pages) || !pages.length || pages.length>8 || original!==encode(store,origin,pages))
      throw Error('Existing file preserved. Check the website, store and local edits.')
    return null
  },limit)
  if(!remove){
    const {renderPages}=await import('./install-preview.js')
    edit.next=encode(store,origin,await renderPages(source,origin,paths))
    if(Buffer.byteLength(edit.next)>limit)throw Error('Choose fewer public pages. The snapshot exceeds 128 KiB.')
  }
  if(check && edit.next!==edit.original)throw Error('The website snapshot changed. Review a new preview.')
  // Bind consent to the original bytes, operation, destination and new bytes, including removal.
  const review=digest([process.cwd(),edit.file,edit.original,edit.next])
  if(write && approval!==review)throw Error('Snapshot or destination changed. Review a new preview.')
  if(!write && !check && !remove)console.log(edit.next.trimEnd())
  if(!write && edit.next!==edit.original){
    commit([edit],false,()=>{})
    console.log('Preview only. To '+(remove?'remove ':'write ')+edit.file+' after review, repeat with --write --approve-snapshot '+review)
  }else commit([edit],write)
}
