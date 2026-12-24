import { dev } from '$app/env'

/** The address of a program in this folder. Vite serves the source while you develop. */
export const program = (name: 'elements' | 'preview' | 'studio') =>
  dev ? `/src/client/${name}.ts` : `/assets/${name}.js`
