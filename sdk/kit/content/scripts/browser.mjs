// Looks at pages in a real Chrome. Start the site first (`npm run dev`).
//   npm run browser -- before . about     keeps pictures of the pages as they are now
//   npm run browser -- check . about       checks both widths and compares with those pictures
//   npm run browser -- record . journal   films the change from one page to the next (needs ffmpeg)
// Write addresses without the first slash, because Git Bash on Windows changes it. A dot is the homepage.
// Pictures are in .browser. The check fails on accessibility violations, errors, overflow and broken images.
import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { main, run } from './tool.mjs'

const base = process.env.BROWSER_URL || 'http://localhost:3000'
const widths = { phone: [390, 844], desktop: [1440, 1000] }
const session = `site-${process.pid}`
const browser = (args, options) => run('agent-browser', ['--session', session, ...args], { capture: true, ...options })
const data = (args) => {
  const { output } = browser([...args, '--json'], { allowFailure: true })
  const answer = JSON.parse(output.slice(output.indexOf('{')))
  if (!answer.success) throw Error(answer.error ?? 'agent-browser failed')
  return answer.data
}
const nameOf = (path) =>
  path === '/'
    ? 'home'
    : decodeURI(path)
        .slice(1)
        .replace(/[^\p{L}\p{N}-]+/gu, '_')

// Images load when they come near the screen, so the whole page is scrolled once before the picture.
const settle = `(async () => {
  for (let y = 0; y < document.body.scrollHeight; y += innerHeight) { scrollTo(0, y); await new Promise(r => setTimeout(r, 60)) }
  scrollTo(0, 0)
  await Promise.race([Promise.all([...document.images].map(i => i.decode().catch(() => {}))), new Promise(r => setTimeout(r, 5000))])
  return {
    wide: document.documentElement.scrollWidth - innerWidth,
    broken: [...document.images].filter(i => i.complete && !i.naturalWidth).map(i => i.currentSrc || i.src),
    headings: document.querySelectorAll('h1').length,
  }
})()`

function look(path, folder) {
  const problems = []
  for (const [device, [width, height]] of Object.entries(widths)) {
    const at = `${path} on ${device}`
    browser(['set', 'viewport', String(width), String(height)])
    browser(['errors', '--clear'], { allowFailure: true })
    browser(['open', base + path])
    const { wide, broken, headings } = data(['eval', settle]).result
    mkdirSync(`.browser/${folder}`, { recursive: true })
    const picture = `.browser/${folder}/${nameOf(path)}-${device}.png`
    rmSync(picture, { force: true })
    // The browser runs in its own process with another working folder, so it gets full paths.
    browser(['screenshot', '--full', resolve(picture)])
    if (!existsSync(picture)) throw Error(`${picture} was not saved`)
    if (folder === 'before') continue
    if (wide > 0) problems.push(`${at}: ${wide} px wider than the screen`)
    for (const source of broken) problems.push(`${at}: image does not load: ${source}`)
    if (headings !== 1) problems.push(`${at}: ${headings} main headings instead of one`)
    for (const { text, message } of data(['errors']).errors ?? []) problems.push(`${at}: ${text ?? message}`)
    for (const item of data(['a11y', '--tags', 'wcag2a,wcag2aa,wcag21a,wcag21aa,wcag22aa']).violations)
      problems.push(`${at}: ${item.help} (${item.id}): ${item.nodes.map((node) => node.target.join(' ')).join(', ')}`)
    const old = `.browser/before/${nameOf(path)}-${device}.png`
    if (existsSync(old)) {
      const difference = `.browser/${folder}/${nameOf(path)}-${device}-changes.png`
      const result = browser(
        ['diff', 'screenshot', '--full', '--baseline', resolve(old), '--output', resolve(difference)],
        {
          allowFailure: true,
        },
      )
      console.log(`${at}: ${result.output.replace(/\s+/g, ' ')}`)
    }
    console.log(`${at}: ${picture}`)
  }
  return problems
}

main(async () => {
  const [action, ...given] = process.argv.slice(2)
  const paths = given.map((path) => (path === '.' ? '/' : `/${path.replace(/^\//, '')}`))
  if (paths.some((path) => /^\/[A-Z]:/i.test(path)))
    throw Error('Leave out the first slash: npm run browser -- check about')
  if (!['before', 'check', 'record'].includes(action) || !paths.length)
    throw Error('npm run browser -- before|check about [journal …]\nnpm run browser -- record . journal')
  await fetch(base).catch(() => {
    throw Error(`Nothing answers on ${base}. Start the site with "npm run dev".`)
  })
  try {
    if (action === 'record') {
      if (paths.length !== 2) throw Error('Name two pages')
      mkdirSync('.browser', { recursive: true })
      browser(['set', 'viewport', '1440', '1000'])
      browser(['open', base + paths[0]])
      browser(['record', 'start', resolve('.browser/transition.webm'), '--fps', '60', '--contact-sheet'])
      // A click, not an address: only a link inside the page starts a transition.
      browser([
        'eval',
        `document.querySelector('main a[href="${quoted(paths[1])}"], a[href="${quoted(paths[1])}"]').click()`,
      ])
      browser(['wait', '1500'])
      console.log(browser(['record', 'stop']).output)
      return
    }
    const problems = paths.flatMap((path) => look(path, action === 'before' ? 'before' : 'after'))
    if (problems.length) throw Error(`\n${problems.join('\n')}`)
    console.log(
      action === 'before'
        ? 'Saved. Make the change, then run "check".'
        : 'No problems found. Now look at the pictures yourself.',
    )
  } finally {
    browser(['close'], { allowFailure: true })
  }
})

function quoted(value) {
  return value.replace(/["\\]/g, '\\$&').replace(/'/g, "\\'")
}
