// `npm run setup` writes these to .env. Neither value is secret: the browser needs both for the Studio.
export const projectId = process.env.SANITY_PROJECT_ID || ''
export const dataset = process.env.SANITY_DATASET || 'production'
export const apiVersion = '2026-12-01'
export const studioPath = '/studio'
