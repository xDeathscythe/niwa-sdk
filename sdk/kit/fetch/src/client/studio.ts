// The Studio, only on /studio. With import() Vite also loads the styles of these packages.
const [{ renderStudio }, { default: config }] = await Promise.all([import('sanity'), import('../../sanity.config.ts')])
document.body.style.margin = '0'
renderStudio(document.getElementById('studio'), config)

export {}
