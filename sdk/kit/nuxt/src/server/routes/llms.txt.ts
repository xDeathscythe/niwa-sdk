import { defineHandler } from 'nuxt/server'
import { defaultLanguage } from '../../../sanity/languages.ts'
import { llms } from '../files.ts'

export default defineHandler(() => llms(defaultLanguage))
