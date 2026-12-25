// The owner's chat beside their own website. "Open beside your website" in the Niwa workspace opens the site with #niwa-owner
// and so marks the owner's browser. The mark only loads the panel. The panel is a page of Niwa and checks who is there.
export function ownerDock({base,store}){
  try{
    const mark='niwa:owner:'+store,open=/[#&]niwa-owner(?:&|$)/.test(location.hash)
    if(open){
      history.replaceState(history.state,'',location.pathname+location.search)
      localStorage.setItem(mark,'1')
    }
    if(!localStorage.getItem(mark) || window.NiwaSiteDock)return
    window.NiwaSiteDock={panel:base+'/site-panel/'+encodeURIComponent(store),title:'Niwa',open,
      avatar:base+'/app/assets/img/niwa-admin-personal-assistant.png',forget:()=>localStorage.removeItem(mark)}
    const script=document.createElement('script')
    script.src=base+'/site-dock.js'
    document.head.append(script)
  }catch{/* Without storage this browser keeps the visitors' chat. */}
}
