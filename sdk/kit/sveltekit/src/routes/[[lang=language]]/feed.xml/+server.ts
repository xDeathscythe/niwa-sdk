import { defaultLanguage } from '../../../../sanity/languages.ts'
import { feed } from '../../../server/files.ts'
import type { RequestHandler } from './$types'

export const GET: RequestHandler = ({ params }) => feed(params.lang ?? defaultLanguage)
