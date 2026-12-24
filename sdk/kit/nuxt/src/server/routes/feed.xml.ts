import { defineHandler } from 'nuxt/server'
import { defaultLanguage } from '../../../sanity/languages.ts'
import { feed } from '../files.ts'

export default defineHandler(() => feed(defaultLanguage))
