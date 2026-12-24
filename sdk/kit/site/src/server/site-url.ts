const host =
  process.env.SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL && `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`)

/** Public origin of the site, without a slash at the end. */
export const origin = new URL(host || 'http://localhost:3000').origin
export const absolute = (path: string) => (path === '/' ? origin : origin + encodeURI(path))

/** Previews and password-protected copies stay out of search engines. */
export const indexable = () => !process.env.SITE_PASSWORD && (process.env.VERCEL_ENV ?? 'production') === 'production'
