import tailwindcss from '@tailwindcss/vite'
import { defineNuxtConfig } from 'nuxt/config'
import { publicValues } from './src/client/values.ts'

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  srcDir: 'src',
  serverDir: 'src/server',
  // Components are imported by name, as in every other file of the project.
  components: false,
  // Pages are HTML without Vue. The programs for the browser are in src/client.
  features: { noScripts: 'all' },
  // A page prepared in advance would count as a visit and open the chat before anybody sees it.
  experimental: { speculationRules: false },
  devtools: { enabled: false },
  telemetry: false,
  vue: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('site-') } },
  vite: { plugins: [tailwindcss()], define: publicValues() },
})
