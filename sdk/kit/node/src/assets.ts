import { readFileSync } from 'node:fs'

// During development Vite serves the sources. The build gives them other names and lists those in a file.
const built: Record<string, { file: string }> | null = import.meta.env.DEV
  ? null
  : JSON.parse(readFileSync('dist/client/.vite/manifest.json', 'utf8'))

/** The address of a browser file. New files are also named in vite.config.ts. */
export const asset = (source: string) => `/${built ? built[source].file : source}`
