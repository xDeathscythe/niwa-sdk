import { defineHandler } from 'nuxt/server'
import { sitemap } from '../files.ts'

export default defineHandler(() => sitemap())
