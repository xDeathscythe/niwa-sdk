import { index, type RouteConfig, route } from '@react-router/dev/routes'

export default [
  route('robots.txt', 'routes/robots.ts'),
  route('sitemap.xml', 'routes/sitemap.ts'),
  route(':language?/llms.txt', 'routes/llms.ts'),
  // kit:blog
  route(':language?/feed.xml', 'routes/feed.ts'),
  // /kit:blog
  route('api/contact', 'routes/contact.ts'),
  route('api/revalidate', 'routes/revalidate.ts'),
  route('api/draft/enable', 'routes/draft-enable.ts'),
  route('api/draft/disable', 'routes/draft-disable.ts'),
  route('studio/*', 'routes/studio.tsx'),
  // Every page comes from Sanity. React Router does not count the homepage to "*".
  index('routes/page.tsx', { id: 'home' }),
  route('*', 'routes/page.tsx'),
] satisfies RouteConfig
