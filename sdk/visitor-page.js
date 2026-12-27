// Match the merchant's public URLs locally. Only catalog IDs and known public page paths can leave the browser.
export function visitorPage(catalog,widget,address,selection){
  const page=new URL(address),{products,store}=catalog
  const client={}
  if(!URL.canParse(store?.url) || page.origin!==new URL(store.url).origin)return {productId:selection,client}
  const path=page.pathname.replace(/\/$/,'')||'/'
  if(widget?.pagePaths?.includes(path))client.page=path
  const id=selection || page.searchParams.get('niwa_offer') || page.searchParams.get('product')
  if(id && products.some(p=>p.id===id))return {productId:id,client}
  const matches=[],family=[]
  for(const p of products){
    if(!p.url || !URL.canParse(p.url))continue
    const url=new URL(p.url)
    if(url.origin!==page.origin || (url.pathname.replace(/\/$/,'')||'/')!==path)continue
    family.push(p)
    if([...url.searchParams].every(([key,value])=>page.searchParams.get(key)===value))matches.push(p)
  }
  if(matches.length===1 && (path!=='/' || new URL(matches[0].url).search))return {productId:matches[0].id,client}
  const group=family[0]?.variant?.groupId
  if(path!=='/' && widget?.pagePaths && group && family.every(p=>p.variant?.groupId===group))client.group=group
  return {client}
}
