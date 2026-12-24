import { languageIds } from '../../../../../sanity/languages.ts'
import { llms } from '../../../../server/files.ts'

export const dynamic = 'force-static'
export const generateStaticParams = () => languageIds.map((lang) => ({ lang }))

export const GET = async (_: Request, { params }: { params: Promise<{ lang: string }> }) => llms((await params).lang)
