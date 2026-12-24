// The Studio is a React program. It runs only in the browser and only at /studio.
// Loaded with import(), because Vite adds the style sheets of a package only to those.
const [{ renderStudio }, { default: config }] = await Promise.all([import('sanity'), import('../../sanity.config.ts')])

renderStudio(document.getElementById('studio'), config, { reactStrictMode: false })
