// Runs the site for development: the server of kit.json, the browser files, the queries and, until a
// Sanity project is connected, the example content.
// The server starts again when a file under `watch` in kit.json changes. Templates need no restart.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, statSync, watch } from 'node:fs'
import { readEnv } from './tool.mjs'

const env = { ...readEnv(), ...process.env, SITE_DEV: '1' }
const connected = Boolean(env.SANITY_PROJECT_ID)
if (!connected) env.SANITY_API_HOST ||= 'http://127.0.0.1:3999'
const { dev } = JSON.parse(readFileSync('kit.json', 'utf8'))

const windows = process.platform === 'win32'
const running = new Set()
function start([name, ...args]) {
  // Outside Windows each program leads its own group, so the programs it starts stop with it.
  const child = spawn(name === 'node' ? process.execPath : name, args, { env, stdio: 'inherit', detached: !windows })
  running.add(child)
  child.on('error', (error) => console.error(`${name}: ${error.message}`))
  child.on('exit', () => running.delete(child))
  return child
}
function kill(child) {
  if (!running.has(child) || !child.pid) return
  if (windows) spawnSync('taskkill', ['/F', '/T', '/PID', String(child.pid)], { stdio: 'ignore' })
  else process.kill(-child.pid)
}
function stop() {
  for (const child of running) kill(child)
  process.exit()
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)

// The server reads this file when it starts.
spawnSync(process.execPath, ['scripts/export.mjs'], { stdio: 'inherit' })
start(['node', '--watch', '--watch-preserve-output', 'scripts/export.mjs'])
start(['node', 'scripts/assets.mjs', '--watch'])
if (!connected) start(['node', 'scripts/demo.mjs'])
// The Studio takes a minute, so it is made once. After a change of the schema run "npm run studio".
else if (!existsSync('public/studio/index.html')) start(['node', 'scripts/studio.mjs'])

let server = start(dev.server)
let timer
for (const place of ['sanity/export.json', 'src/i18n', ...(dev.watch ?? [])])
  watch(place, { recursive: statSync(place).isDirectory() }, (_, file) => {
    // Python writes these when it starts.
    if (file?.includes('__pycache__')) return
    clearTimeout(timer)
    timer = setTimeout(() => {
      kill(server)
      server = start(dev.server)
    }, 200)
  })
