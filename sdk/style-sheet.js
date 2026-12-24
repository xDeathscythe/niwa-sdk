/**
 * Styles for the page or a shadow root without a <style> element, so a site with a strict content security policy
 * does not have to allow inline styles. Browsers from before 2023 get the element.
 */
export function styleSheet(root=document,css=''){
  if('adoptedStyleSheets' in Document.prototype && 'replaceSync' in CSSStyleSheet.prototype){
    const sheet=new CSSStyleSheet()
    let text=css
    sheet.replaceSync(css)
    root.adoptedStyleSheets=[...root.adoptedStyleSheets,sheet]
    return {
      get textContent(){return text},
      set textContent(value){text=value;sheet.replaceSync(value)},
      remove(){root.adoptedStyleSheets=root.adoptedStyleSheets.filter(item=>item!==sheet)}
    }
  }
  const node=document.createElement('style')
  node.textContent=css
  ;(root.head??root).append(node)
  return node
}
