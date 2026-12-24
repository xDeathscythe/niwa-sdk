import { defineHandler } from 'nuxt/server'
import { robots } from '../files.ts'

export default defineHandler(() => robots())
