// Connects a Sanity project: project, dataset, CORS, tokens, webhook, example content and .env.
// Safe to run again: it skips what .env or Sanity already has.
//   npm run setup
//   npm run setup -- --yes --name "My site" --site https://www.example.com
//   npm run setup -- --project abc123 --dataset production --no-seed
import { randomBytes } from 'node:crypto'
import { createInterface } from 'node:readline/promises'
import { parseArgs } from 'node:util'
import { contentTypes } from '../sanity/roles.ts'
import { main, readEnv, run, saveEnv } from './tool.mjs'

const { values: flags } = parseArgs({
  allowNegative: true,
  options: {
    project: { type: 'string' },
    dataset: { type: 'string' },
    name: { type: 'string' },
    site: { type: 'string' },
    organization: { type: 'string' },
    seed: { type: 'boolean' },
    yes: { type: 'boolean' },
  },
})

const sanity = (args, options) => run('sanity', args, options)
const json = (args) => JSON.parse(sanity(args, { capture: true }).output)

async function ask(question, fallback) {
  if (flags.yes) return fallback
  const input = createInterface({ input: process.stdin, output: process.stdout })
  try {
    return (await input.question(`${question}${fallback ? ` [${fallback}]` : ''}: `)).trim() || fallback
  } finally {
    input.close()
  }
}
const step = (text) => console.log(`\n${text}`)

main(async () => {
  if (!sanity(['whoami'], { capture: true, allowFailure: true }).ok) {
    if (flags.yes) throw Error('Sign in first: npx sanity login')
    step('Sign in to Sanity')
    sanity(['login'])
  }

  const env = readEnv()
  let project = flags.project ?? env.SANITY_PROJECT_ID
  const dataset = flags.dataset ?? (env.SANITY_DATASET || 'production')
  if (!project) project = await ask('ID of an existing Sanity project, or Enter for a new one', '')
  if (!project) {
    const name = flags.name ?? (await ask('Name of the new project', 'Website'))
    step(`Creating the project ${name}`)
    const created = json([
      'projects',
      'create',
      name,
      '--json',
      '--yes',
      ...(flags.organization ? ['--organization', flags.organization] : []),
    ])
    project = created.projectId
  }
  if (!/^[a-z0-9-]+$/.test(project ?? '')) throw Error('That is not a Sanity project ID')
  // Saved at once, so a second run continues with this project.
  saveEnv({ SANITY_PROJECT_ID: project, SANITY_DATASET: dataset })

  const on = ['--project', project]
  const datasets = sanity(['datasets', 'list', ...on], { capture: true })
    .output.split('\n')
    .map((line) => line.trim())
  if (!datasets.includes(dataset)) {
    step(`Creating the dataset ${dataset}`)
    sanity(['datasets', 'create', dataset, '--visibility', 'public', ...on])
  }

  const site = (flags.site ?? env.SITE_URL) || (await ask('Public address of the site, or Enter to add it later', ''))
  if (site && (!URL.canParse(site) || new URL(site).protocol !== 'https:'))
    throw Error('Give the address with https://')
  const origin = site ? new URL(site).origin : ''
  step('Allowing the Studio on this computer and on the site')
  // Sanity refuses an address it already has. That is fine.
  for (const address of ['http://localhost:3000', origin].filter(Boolean))
    sanity(['cors', 'add', address, '--credentials', '--yes', ...on], { capture: true, allowFailure: true })
  const allowed = sanity(['cors', 'list', ...on], { capture: true }).output
  if (!allowed.includes('http://localhost:3000'))
    throw Error('Sanity did not accept http://localhost:3000 as a CORS origin')
  if (origin) saveEnv({ SITE_URL: origin })

  step('Making the keys')
  const token = (label, role) => json(['tokens', 'create', label, '--role', role, '--json', '--yes', ...on]).token
  if (!env.SANITY_READ_TOKEN || flags.project) saveEnv({ SANITY_READ_TOKEN: token('Website preview', 'viewer') })
  if (!env.SANITY_WRITE_TOKEN || flags.project) saveEnv({ SANITY_WRITE_TOKEN: token('Website contact form', 'editor') })
  const secret = env.SANITY_WEBHOOK_SECRET || randomBytes(32).toString('hex')
  saveEnv({ SANITY_WEBHOOK_SECRET: secret })

  if (origin) {
    step('Adding the webhook that updates the site after a publish')
    const url = `${origin}/api/revalidate`
    const path = `v2025-02-19/hooks/projects/${project}`
    const hooks = json(['api', path, ...on])
    const old = hooks.find((hook) => hook.url === url && hook.dataset === dataset)
    const body = JSON.stringify({
      type: 'document',
      name: 'Update the website',
      url,
      dataset,
      apiVersion: 'v2025-02-19',
      httpMethod: 'POST',
      includeDrafts: false,
      secret,
      rule: {
        on: ['create', 'update', 'delete'],
        filter: `_type in ${JSON.stringify([...contentTypes, 'redirect'])}`,
        projection: '{_id, _type}',
      },
    })
    const address = old ? `${path}/${old.id}` : path
    sanity(
      ['api', address, '-X', old ? 'PATCH' : 'POST', '-H', 'Content-Type: application/json', '--input', '-', ...on],
      {
        capture: true,
        input: body,
      },
    )
  } else
    console.log('\nThe webhook needs the public address. Run "npm run setup -- --site https://…" when you have it.')

  const seed =
    flags.seed ?? (flags.yes || /^y/i.test(await ask('Add the example content? Existing documents stay. (y/n)', 'y')))
  if (seed) {
    step('Adding the example content')
    sanity(['datasets', 'import', 'sanity/seed/content.ndjson', '--dataset', dataset, '--missing', ...on])
  }
  step('Sending the schema to Sanity, for the AI features')
  if (!sanity(['schemas', 'deploy'], { allowFailure: true }).ok)
    console.log(
      'The schema was not sent. The site works without it. For the AI translation run: npx sanity schemas deploy',
    )

  console.log(`\nReady. Start with "npm run dev", then open http://localhost:3000/studio.
Copy the values of .env to your host. ${origin ? '' : 'Run this again with --site when the site has an address.'}`)
})
