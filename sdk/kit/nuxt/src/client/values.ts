// Public values that the Studio needs in the browser. nuxt.config.ts and browser.config.ts both set them.
export const publicValues = () => ({
  'process.env.SANITY_PROJECT_ID': JSON.stringify(process.env.SANITY_PROJECT_ID ?? ''),
  'process.env.SANITY_DATASET': JSON.stringify(process.env.SANITY_DATASET ?? 'production'),
})
