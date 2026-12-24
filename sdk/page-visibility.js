// Only the current pathname participates. No query, fragment or page address leaves the browser.
export function literalPath(path){
  try{return decodeURIComponent(path).normalize('NFC')}
  catch{return path.normalize('NFC')}
}

// A rolling checksum narrows long paths to plausible literal matches before a full digest comparison.
export function checksum(text){
  let sum=0
  for(let i=0;i<text.length;i++)sum+=text.charCodeAt(i)*(i+1)
  return sum
}

function* candidates(path,rule){
  const n=rule.length
  if(!Number.isInteger(n) || n<1 || n>500 || n>path.length || rule.exact && n!==path.length)return
  let sum=0,weighted=0
  for(let i=0;i<n;i++){
    const code=path.charCodeAt(i)
    sum+=code
    weighted+=code*(i+1)
  }
  for(let i=0;i<=path.length-n;i++){
    if(weighted===rule.check)yield path.slice(i,i+n)
    if(i+n===path.length)break
    const next=path.charCodeAt(i+n)
    weighted+=n*next-sum
    sum+=next-path.charCodeAt(i)
  }
}

async function match(config,path,kind){
  if(config.blog && (kind==='blog'||kind==='article'))return 'all'
  if(!Array.isArray(config.rules) || config.rules.length>50)return 'all'
  if(path.length>8192 && config.rules.length)return config.rules[0].scope
  const digests=new Map()
  for(const rule of config.rules){
    for(const value of candidates(path,rule)){
      if(!digests.has(value)){
        if(digests.size>=128)return rule.scope
        const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))
        digests.set(value,btoa(String.fromCharCode(...new Uint8Array(digest))))
      }
      if(digests.get(value)===rule.digest)return rule.scope
    }
  }
  return ''
}

export function watchVisibility(host,config,signal,change){
  const blocked=config.rules?.some(rule=>rule.scope==='all')?'all':'tools'
  let currentPath,currentKind,revision=0,settled
  const update=()=>{
    const path=literalPath(location.pathname)
    const kind=config.blog?document.documentElement.dataset.niwaPageType:undefined
    if(signal.aborted || path===currentPath && kind===currentKind)return settled
    currentPath=path
    currentKind=kind
    const sequence=++revision
    host.hidden=true
    host.style.setProperty('display','none','important')
    let timer
    const deadline=new Promise(resolve=>{timer=setTimeout(()=>resolve(blocked),750)})
    settled=Promise.race([match(config,path,kind),deadline]).catch(()=>blocked).then(scope=>{
      clearTimeout(timer)
      if(signal.aborted)return
      if(sequence!==revision)return settled
      host.hidden=scope==='all'
      if(!host.hidden)host.style.removeProperty('display')
      change(scope)
    })
    return settled
  }
  window.navigation?.addEventListener('currententrychange',update,{signal})
  window.addEventListener('popstate',update,{signal})
  window.addEventListener('pageshow',update,{signal})
  if(config.blog){
    const marker=new MutationObserver(update)
    marker.observe(document.documentElement,{attributes:true,attributeFilter:['data-niwa-page-type']})
    signal.addEventListener('abort',()=>marker.disconnect(),{once:true})
  }
  return update()
}
