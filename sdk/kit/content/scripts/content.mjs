// Backs up a dataset, or copies one environment to another.
//   npm run content -- backup [dataset]
//   npm run content -- copy production staging --replace staging
import { mkdirSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { main, readEnv, run } from './tool.mjs'

const usage = 'npm run content -- backup [dataset]\nnpm run content -- copy FROM TO --replace TO'

function backup(dataset, project) {
  mkdirSync('backups', { recursive: true })
  const file = `backups/${dataset}-${new Date().toISOString().replace(/[:.]/g, '-')}.tar.gz`
  run('sanity', ['datasets', 'export', dataset, file, '--project', project])
  console.log(`Saved ${file}`)
  return file
}

main(async () => {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { replace: { type: 'string' } } })
  const env = { ...readEnv(), ...process.env }
  const project = env.SANITY_PROJECT_ID
  if (!project) throw Error('Run "npm run setup" first')
  const [action, from, to] = positionals
  if (action === 'backup') return void backup(from ?? env.SANITY_DATASET ?? 'production', project)
  if (action !== 'copy' || !from || !to || from === to) throw Error(usage)
  // Naming the target twice is the confirmation: the copy overwrites documents there.
  if (values.replace !== to) throw Error(`This overwrites documents in ${to}. Repeat the command with --replace ${to}`)
  const datasets = run('sanity', ['datasets', 'list', '--project', project], { capture: true }).output
  const exists = datasets.split('\n').some((line) => line.trim() === to)
  if (exists) backup(to, project)
  else run('sanity', ['datasets', 'create', to, '--visibility', 'public', '--project', project])
  const file = backup(from, project)
  run('sanity', [
    'datasets',
    'import',
    file,
    '--dataset',
    to,
    '--replace',
    '--allow-assets-in-different-dataset',
    '--project',
    project,
  ])
  console.log(`Copied ${from} to ${to}. Documents that exist only in ${to} stay there.`)
})
