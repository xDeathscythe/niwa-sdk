/** The script of a program in this folder, for useHead. Vite serves the source while you develop. */
export const program = (name: 'elements' | 'preview' | 'studio') => ({
  type: 'module' as const,
  src: import.meta.dev ? `/_nuxt/client/${name}.ts` : `/assets/${name}.js`,
})
