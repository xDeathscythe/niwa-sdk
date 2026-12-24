// The closed launcher needs a small part of the original style sheet. This keeps every rule that can match it, in order,
// and leaves the open chat, products and calendar to the chat file.
const base=/^(niwa-widget(--[\w-]+)?|niwa-orb|(niwa-morph|niwa-center)(--(left|right|dot|head|text))?|(niwa-morph|niwa-center)__(chat|pill|label|orb|badge|input|textarea|send|send--disabled))$/
export function launcherCss(css){
  const names=new Set()
  function rules(text){
    let out='',i=0
    while(i<text.length){
      const open=text.indexOf('{',i)
      if(open<0)break
      let depth=1,end=open+1
      while(depth&&end<text.length){const c=text[end++];if(c==='{')depth++;else if(c==='}')depth--}
      const head=text.slice(i,open).trim(),body=text.slice(open+1,end-1)
      i=end
      if(head.startsWith('@keyframes')||head.startsWith('@-webkit-keyframes'))out+='\0'+head+'{'+body+'}\0'
      else if(head.startsWith('@property'))out+=head+'{'+body+'}'
      else if(head.startsWith('@')){const inner=rules(body);if(inner)out+=head+'{'+inner+'}'}
      else{
        // Selector lists inside :is() and :where() stay whole.
        const parts=[];let level=0,last=0
        for(let k=0;k<=head.length;k++){const c=head[k];if(c==='('||c==='[')level++;else if(c===')'||c===']')level--;else if((c===','&&!level)||k===head.length){parts.push(head.slice(last,k));last=k+1}}
        const kept=parts.filter(part=>{
          const classes=[...part.replace(/:not\([^)]*\)/g,'').matchAll(/\.([\w-]+)/g)].map(m=>m[1])
          return part.includes(':is(')||part.includes(':where(')?classes.some(name=>base.test(name)) && !/--open|--closing|is-/.test(part)
            :classes.every(name=>base.test(name))
        })
        if(kept.length){
          out+=kept.join(',')+'{'+body+'}'
          for(const m of body.matchAll(/animation(?:-name)?:([^;}]+)/g))for(const word of m[1].split(/[\s,]+/))names.add(word)
        }
      }
    }
    return out
  }
  const out=rules(css.replace(/\/\*[^]*?\*\//g,''))
  return out.replace(/\0(@(?:-webkit-)?keyframes\s+([\w-]+)[^\0]*)\0/g,(_,rule,name)=>names.has(name)?rule:'')
}
