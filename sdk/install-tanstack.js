// Follow a static React Start root to its HTML document without evaluating project code.
export function tanstackDocument(file,program,render){
  const invalid=()=>{throw Error('Expected one static TanStack Start document with Scripts in '+file)}
  const imports=new Map()
  let exported,init
  for(const node of program.body){
    if(node.type==='ImportDeclaration' && node.source.value==='@tanstack/react-router' && node.importKind!=='type'){
      for(const item of node.specifiers)if(item.type==='ImportSpecifier' && item.importKind!=='type')
        imports.set(item.local.name,item.imported.name)
    }
    if(node.type==='ExportNamedDeclaration' && node.declaration?.kind==='const'){
      const route=node.declaration.declarations.find(d=>d.id.name==='Route')
      if(route){exported=node;init=route.init}
    }
  }
  const factory=init?.callee
  const named=(node,name)=>node?.type==='Identifier' && imports.get(node.name)===name
  if(init?.type!=='CallExpression' || init.arguments.length!==1 ||
      !(named(factory,'createRootRoute') || (factory?.type==='CallExpression' &&
        !factory.arguments.length && named(factory.callee,'createRootRouteWithContext'))))invalid()
  const options=init.arguments[0]
  if(options.type!=='ObjectExpression' || options.properties.some(p=>p.computed || p.type==='SpreadElement'))invalid()
  const slot=name=>{
    const fields=options.properties.filter(p=>p.key.name===name || p.key.value===name)
    if(fields.length>1 || (fields.length && !fields[0].value))invalid()
    return fields[0]?.value
  }
  let html=render(slot('shellComponent')??slot('component'))
  // The canonical starter wraps Outlet in a local document component.
  if(html?.type==='JSXElement' && html.openingElement.name.name!=='html'){
    const name=html.openingElement.name
    if(name.type!=='JSXIdentifier')invalid()
    html=render(name)
  }
  return {html,exported,beforeScripts(body){
    const slots=body.children.filter(n=>n.type==='JSXElement' && imports.get(n.openingElement.name.name)==='Scripts')
    if(slots.length!==1)invalid()
    return slots[0].start
  }}
}
