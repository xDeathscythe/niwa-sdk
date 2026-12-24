// Makes the browser files: styles from src/styles.css, the elements and the preview from src/client.
//   node scripts/assets.mjs           once, small, for the build
//   node scripts/assets.mjs --watch   again after every change
// Templates name them /assets/site.css, /assets/elements.js and /assets/preview.js.
import { spawn } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { context } from 'esbuild'
import { binary } from './tool.mjs'

const watch = process.argv.includes('--watch')
const folder = 'public/assets'
rmSync(folder, { recursive: true, force: true })
mkdirSync(folder, { recursive: true })

const scripts = await context({
  entryPoints: ['src/client/elements.ts', 'src/client/preview.ts'],
  outdir: folder,
  bundle: true,
  // The players become files of their own that only a page with a video or animation loads.
  splitting: true,
  format: 'esm',
  target: 'es2022',
  minify: !watch,
  define: { 'process.env.NODE_ENV': '"production"' },
  logLevel: 'warning',
})
const styles = spawn(
  process.execPath,
  [
    binary('@tailwindcss/cli'),
    '-i',
    'src/styles.css',
    '-o',
    `${folder}/site.css`,
    watch ? '--watch=always' : '--minify',
  ],
  { stdio: ['ignore', 'ignore', 'inherit'] },
)
styles.on('exit', (code) => {
  process.exitCode = code ?? 1
})
if (watch) await scripts.watch()
else {
  await scripts.rebuild()
  await scripts.dispose()
}
