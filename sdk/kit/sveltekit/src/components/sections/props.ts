import type { Section } from '../../../sanity/types.ts'
import type { Offer } from '../../server/niwa.ts'

/** What every section gets from its page. */
export type Context = { language: string; path: string; offers: Offer[] | null }
export type Props<T extends Section['_type']> = Extract<Section, { _type: T }> & Context
