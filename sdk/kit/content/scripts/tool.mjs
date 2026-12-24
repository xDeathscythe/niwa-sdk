// Runs a command line tool of this project. No shell is involved, so names and paths need no quoting.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

/** The program file of an installed package. */
export function binary(name) {
  const file = `node_modules/${name}/package.json`
  if (!existsSync(file)) throw Error('Run "npm install" first')
  const { bin } = JSON.parse(readFileSync(file, 'utf8'))
  // A package can name its only command differently, as @tailwindcss/cli does.
  const program = typeof bin === 'string' ? bin : (bin[name.split('/').pop()] ?? Object.values(bin)[0])
  return `node_modules/${name}/${program}`
}

/** Shows the output of the tool, or returns it with `capture`. Stops with the message of the tool when it fails. */
export function run(name, args, { capture = false, input, allowFailure = false } = {}) {
  // KIT_TOOL replaces the tool in tests.
  const result = spawnSync(process.execPath, [process.env.KIT_TOOL || binary(name), ...args], {
    encoding: 'utf8',
    input,
    maxBuffer: 64 * 1024 * 1024,
    stdio: [input === undefined ? 'inherit' : 'pipe', capture ? 'pipe' : 'inherit', capture ? 'pipe' : 'inherit'],
  })
  if (result.status !== 0 && !allowFailure) throw Error((result.stderr || `${name} ${args[0]} failed`).trim())
  return { ok: result.status === 0, output: (result.stdout ?? '').trim() }
}

export const readEnv = () => (existsSync('.env') ? parseEnv(readFileSync('.env', 'utf8')) : {})

/** Changes single lines of .env and keeps the rest, comments included. */
export function saveEnv(values) {
  let text = existsSync('.env')
    ? readFileSync('.env', 'utf8')
    : existsSync('.env.example')
      ? readFileSync('.env.example', 'utf8')
      : ''
  for (const [name, value] of Object.entries(values)) {
    const row = `${name}=${/^[\w.:/@-]*$/.test(value) ? value : JSON.stringify(value)}`
    const old = new RegExp(`^${name}=.*$`, 'm')
    text = old.test(text) ? text.replace(old, () => row) : `${text.replace(/\n*$/, '\n')}${row}\n`
  }
  writeFileSync('.env', text, { mode: 0o600 })
}

/** Ends a script with one plain sentence instead of a stack trace. */
export const main = (work) =>
  work().catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
