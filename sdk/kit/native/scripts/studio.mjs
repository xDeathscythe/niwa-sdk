// Builds the Studio into public/studio. The server answers every address below /studio with its index.html.
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { main, run } from './tool.mjs'

main(async () => {
  rmSync('public/studio', { recursive: true, force: true })
  // sanity.cli.ts reads the project from process.env. Values that are already set stay.
  if (existsSync('.env')) process.loadEnvFile('.env')
  if (!process.env.SANITY_PROJECT_ID) {
    console.log('No Studio yet. Connect a project with "npm run setup".')
    return
  }
  run('sanity', ['build', 'public/studio', '--yes'])
  if (!existsSync('public/studio/index.html')) throw Error('The Studio was not built')
  // Files that Sanity needs only while it builds.
  rmSync('.sanity', { recursive: true, force: true })
  // Sanity copies everything in public. The server has it already.
  for (const name of readdirSync('public')) if (name !== 'studio') rmSync(`public/studio/${name}`, { recursive: true })
})
