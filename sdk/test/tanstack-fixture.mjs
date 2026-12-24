import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'

// https://tanstack.com/start/latest/docs/framework/react/build-from-scratch
// Cover the starter's document wrapper and the shellComponent form used by other exports.
export function startDocument(shell=false){
  return [
    "import {createRootRoute, HeadContent, Scripts, Outlet} from '@tanstack/react-router'",
    shell?"export const Route=createRootRoute({shellComponent:Document,component:Outlet})":
      "export const Route=createRootRoute({component:Root})\r\nfunction Root(){return <Document><Outlet /></Document>}",
    'function Document({children}:{children:React.ReactNode}){return <html lang="en"><head><HeadContent /></head>'+
      '<body data-layout="untouched">{children}<Scripts /></body></html>}'
  ].join('\r\n')
}

export const startDeps={'@tanstack/react-start':'1',vite:'8'}
export const routeFile='src/routes/__root.tsx'

export async function writeRoutes(cwd){
  const put=(name,source)=>writeFile(join(cwd,name),source)
  await put('vite.config.ts',"import {defineConfig} from 'vite'\nimport {tanstackStart} from '@tanstack/react-start/plugin/vite'\n"+
    "import react from '@vitejs/plugin-react'\nexport default defineConfig({plugins:[tanstackStart(),react()]})")
  await put('tsconfig.json',JSON.stringify({compilerOptions:{target:'ES2022',module:'ESNext',moduleResolution:'Bundler',
    jsx:'react-jsx',strict:true,noEmit:true,skipLibCheck:true},include:['src']}))
  await put('src/router.tsx',"import {createRouter} from '@tanstack/react-router'\nimport {routeTree} from './routeTree.gen'\n"+
    "export function getRouter(){return createRouter({routeTree,scrollRestoration:true})}")
  await put('src/routes/index.tsx',"import {createFileRoute,Link} from '@tanstack/react-router'\n"+
    "export const Route=createFileRoute('/')({component:()=><main><h1>Storefront fixture</h1><Link to='/contact'>Contact</Link></main>})")
  await put('src/routes/contact.tsx',"import {createFileRoute} from '@tanstack/react-router'\n"+
    "export const Route=createFileRoute('/contact')({component:()=><h1>Contact us</h1>})")
}
