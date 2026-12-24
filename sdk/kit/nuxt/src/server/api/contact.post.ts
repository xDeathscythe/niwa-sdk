import { defineHandler } from 'nuxt/server'
import { contact } from '../contact.ts'

export default defineHandler((event) => contact(event.req))
