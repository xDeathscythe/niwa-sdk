// Run after the Shopify widget build, before the SDK client build.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'

const shopify=process.argv[2]
if(!shopify)throw Error('Supply the path to the niwa-shopify checkout.')
const asset=name=>readFileSync(join(shopify,'extensions/niwa-chat/assets',name),'utf8').trimEnd()
const labels=asset('niwa-labels.js'),runtime=asset('niwa-frontend.min.js')
if(!labels.includes('window.NiwaAILabels')||!runtime.includes('.niwa-shortcode__input'))throw Error('Build the Shopify widget first.')
writeFileSync(new URL('../native-visitor-runtime.js',import.meta.url),`// Original niwa-shopify/extensions/niwa-chat assets. Rebuild with src/sync-runtime.mjs.
// Lexical bindings isolate the original proxy, storage and lifecycle from the storefront.
export function boot({window,document,navigator,fetch,localStorage,sessionStorage,setTimeout,clearTimeout,setInterval,clearInterval,requestAnimationFrame,cancelAnimationFrame,MutationObserver,ResizeObserver}) {
${labels}

${runtime}

}
`)
