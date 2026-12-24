import { sitemap } from '../../server/files.ts'

export const dynamic = 'force-static'
export const GET = () => sitemap()
