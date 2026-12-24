import { defineHandler } from 'nuxt/server'
import { clearContent } from '../load.ts'
import { revalidate } from '../webhook.ts'

export default defineHandler((event) => revalidate(event.req, clearContent))
