// Runs the real setup script with a stand-in for the Sanity CLI that writes down every call.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { after, test } from 'node:test'
import { parseEnv } from 'node:util'

const folder = mkdtempSync(join(tmpdir(), 'site-setup-'))
after(() => rmSync(folder, { recursive: true, force: true }))
for (const name of ['scripts', 'sanity', 'package.json', '.env.example'])
  cpSync(name, join(folder, name), { recursive: true })
symlinkSync(resolve('node_modules'), join(folder, 'node_modules'), 'junction')
writeFileSync(
  join(folder, 'fake.cjs'),
  `const fs=require('fs'),args=process.argv.slice(2),all=args.join(' ')
const input=args.includes('--input')?fs.readFileSync(0,'utf8'):undefined
const log=fs.existsSync('log.json')?JSON.parse(fs.readFileSync('log.json')):[]
log.push({args,input});fs.writeFileSync('log.json',JSON.stringify(log))
if(all.startsWith('projects create'))console.log('{"projectId":"new12345"}')
if(all.startsWith('datasets list'))console.log(log.some(c=>c.args[1]==='create'&&c.args[0]==='datasets')?'production':'')
if(all.startsWith('cors list'))console.log('http://localhost:3000')
if(all.startsWith('tokens create'))console.log(JSON.stringify({token:'token-for-'+args[args.indexOf('--role')+1]}))
if(args[0]==='api'&&!args.includes('-X'))console.log(log.some(c=>c.args.includes('POST'))?'[{"id":"h1","url":"https://www.example.com/api/revalidate","dataset":"production"}]':'[]')
`,
)
const setup = (...args: string[]) =>
  spawnSync(process.execPath, ['scripts/setup.mjs', '--yes', ...args], {
    cwd: folder,
    encoding: 'utf8',
    env: { ...process.env, KIT_TOOL: join(folder, 'fake.cjs') },
  })
const calls = () => JSON.parse(readFileSync(join(folder, 'log.json'), 'utf8')) as { args: string[]; input?: string }[]
const env = () => parseEnv(readFileSync(join(folder, '.env'), 'utf8'))

test('setup makes a project and writes what the site needs', () => {
  const result = setup('--name', 'My "new" site', '--site', 'https://www.example.com/')
  assert.equal(result.status, 0, result.stderr)
  const { SANITY_WEBHOOK_SECRET: secret, ...values } = env()
  assert.equal(values.SANITY_PROJECT_ID, 'new12345')
  assert.equal(values.SANITY_READ_TOKEN, 'token-for-viewer')
  assert.equal(values.SANITY_WRITE_TOKEN, 'token-for-editor')
  assert.equal(values.SITE_URL, 'https://www.example.com')
  assert.match(String(secret), /^[0-9a-f]{64}$/)
  // Nothing secret appears on the screen or in the arguments, where other programs can read it.
  for (const text of [result.stdout, JSON.stringify(calls().map((call) => call.args))])
    assert.doesNotMatch(text, new RegExp(`${secret}|token-for`))
  const hook = JSON.parse(String(calls().find((call) => call.args.includes('POST'))?.input))
  assert.equal(hook.secret, secret)
  assert.equal(hook.url, 'https://www.example.com/api/revalidate')
  assert.match(hook.rule.filter, /"redirect"/)
  assert.doesNotMatch(hook.rule.filter, /submission/)
})

test('a second run changes the webhook and makes nothing twice', () => {
  const before = env()
  assert.equal(setup('--no-seed').status, 0)
  assert.deepEqual(env(), before)
  const count = (start: string) => calls().filter((call) => call.args.join(' ').startsWith(start)).length
  assert.equal(count('projects create'), 1)
  assert.equal(count('datasets create'), 1)
  assert.equal(count('tokens create'), 2)
  assert.equal(count('datasets import'), 1)
  assert.equal(calls().filter((call) => call.args.includes('POST')).length, 1)
  assert.equal(calls().filter((call) => call.args.includes('PATCH')).length, 1)
})

test('copying over a dataset needs its name twice', () => {
  const copy = (...args: string[]) =>
    spawnSync(process.execPath, ['scripts/content.mjs', 'copy', 'staging', 'production', ...args], {
      cwd: folder,
      encoding: 'utf8',
      env: { ...process.env, KIT_TOOL: join(folder, 'fake.cjs') },
    })
  const before = calls().length
  assert.equal(copy().status, 1)
  assert.equal(calls().length, before)
  const done = copy('--replace', 'production')
  assert.equal(done.status, 0, done.stderr)
  // The target is saved before it is overwritten.
  const steps = calls()
    .slice(before)
    .map((call) => call.args.slice(0, 3).join(' '))
  assert.deepEqual(
    steps.slice(0, 3).map((step) => step.replace(/ --project.*/, '')),
    ['datasets list', 'datasets export production', 'datasets export staging'],
  )
})
