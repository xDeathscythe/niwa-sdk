import { defaultLanguage } from '../../../../sanity/languages.ts'
import { llms } from '../../../server/files.ts'
import type { RequestHandler } from './$types'

export const GET: RequestHandler = ({ params }) => llms(params.lang ?? defaultLanguage)
