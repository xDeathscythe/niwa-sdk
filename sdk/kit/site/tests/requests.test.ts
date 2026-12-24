import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { defaultLanguage, publicLanguages } from '../sanity/languages.ts'
import { contact, looksAutomatic, readMessage, tooMany } from '../src/server/contact.ts'
// kit:blog
import { getRedirect } from '../src/server/content.ts'
// /kit:blog
import { gate } from '../src/server/gate.ts'
// kit:niwa
import { readOffers } from '../src/server/niwa.ts'
// /kit:niwa
import { preferredLanguage, route, wantsMarkdown } from '../src/server/route.ts'
import { revalidate } from '../src/server/webhook.ts'

const ask = (path: string, headers: Record<string, string> = {}) =>
  new Request(`http://localhost:3000${path}`, { headers })
afterEach(() => {
  delete process.env.SITE_PASSWORD
  delete process.env.SANITY_WEBHOOK_SECRET
})

test('only a client that prefers Markdown gets it', () => {
  assert.equal(wantsMarkdown('text/markdown'), true)
  assert.equal(wantsMarkdown('text/markdown, text/html;q=0.9'), true)
  assert.equal(wantsMarkdown('text/html, text/markdown;q=0.5'), false)
  assert.equal(wantsMarkdown('text/markdown;q=0'), false)
  assert.equal(wantsMarkdown('text/html,application/xhtml+xml,*/*;q=0.8'), false)
  assert.equal(wantsMarkdown(null), false)
})

test('addresses go to the right place', () => {
  assert.deepEqual(route(ask('/about.md')), { type: 'markdown', path: '/about' })
  assert.deepEqual(route(ask('/index.md')), { type: 'markdown', path: '/' })
  assert.equal(route(ask('/api/contact')).type, 'pass')
  assert.equal(route(ask('/studio/structure')).type, 'pass')
  assert.equal(route(ask('/logo.svg')).type, 'pass')
  assert.equal(route(ask('/%E0%A4%A')).type, 'invalid')
  assert.equal(route(ask('//evil.example/')).type, 'invalid')
  assert.equal(route(ask('/llms.txt')).type, 'page')
  assert.deepEqual(route(ask('/about')), { type: 'page', path: '/about', language: defaultLanguage })
})

test('the homepage follows the browser language only on arrival', { skip: publicLanguages.length === 1 }, () => {
  const other = publicLanguages[1].id
  const header = { 'accept-language': `${other}-XX,${defaultLanguage};q=0.5` }
  assert.deepEqual(route(ask('/?a=1', header)), { type: 'redirect', to: `/${other}?a=1`, status: 307 })
  assert.equal(route(ask('/', { ...header, 'sec-fetch-site': 'same-origin' })).type, 'page')
  assert.equal(route(ask('/about', header)).type, 'page')
  assert.equal(route(ask(`/${defaultLanguage}/about`)).type, 'redirect')
})

test('no redirect leaves the site', { skip: publicLanguages.length === 1 }, () => {
  for (const path of [
    `/${defaultLanguage}//evil.example/x`,
    `/${defaultLanguage}///evil.example/x`,
    `/${defaultLanguage}/\\evil.example/x`,
  ]) {
    const { to } = route(ask(path)) as { to: string }
    assert.match(to, /^\/(?!\/)/, path)
  }
})

test('the best language wins, not the first', () => {
  assert.equal(preferredLanguage('fr;q=0.9, it;q=0.8, en;q=0.2', ['en', 'it']), 'it')
  assert.equal(preferredLanguage('sr-Latn-RS', ['en', 'sr', 'sr-Latn']), 'sr-Latn')
  assert.equal(preferredLanguage('sr-RS', ['en', 'sr-Latn']), 'sr-Latn')
  assert.equal(preferredLanguage('de', ['en', 'it']), null)
  assert.equal(preferredLanguage('*', ['en', 'it']), null)
  assert.equal(preferredLanguage(null, ['en', 'it']), null)
})

test('the password is asked everywhere except on the signed webhook', () => {
  assert.equal(gate(ask('/')), null)
  process.env.SITE_PASSWORD = 'client:p:ä'
  const authorization = `Basic ${Buffer.from('client:p:ä').toString('base64')}`
  assert.equal(gate(ask('/', { authorization })), null)
  assert.equal(gate(ask('/'))?.status, 401)
  assert.equal(gate(ask('/', { authorization: 'Basic Y2xpZW50Og==' }))?.status, 401)
  assert.equal(gate(ask('/api/revalidate')), null)
})

test('the webhook refuses a message without a signature', async () => {
  let cleared = 0
  const send = () =>
    revalidate(
      new Request('http://localhost:3000/api/revalidate', { method: 'POST', body: '{}' }),
      () => void cleared++,
    )
  assert.equal((await send()).status, 503)
  process.env.SANITY_WEBHOOK_SECRET = 'secret'
  assert.equal((await send()).status, 401)
  assert.equal(cleared, 0)
})

// kit:blog
test('a redirect works with and without a slash at the end', async () => {
  assert.deepEqual(await getRedirect('/blog'), { to: '/journal', permanent: true })
  assert.equal(await getRedirect('/nothing'), null)
})
// /kit:blog

test('a form without a size is still cut off', async () => {
  let sent = 0
  const body = new ReadableStream({
    pull(stream) {
      sent++
      if (sent > 500) stream.close()
      else stream.enqueue(new TextEncoder().encode('message='.padEnd(1000, 'x')))
    },
  })
  const headers = {
    origin: 'http://localhost:3000',
    host: 'localhost:3000',
    'content-type': 'application/x-www-form-urlencoded',
  }
  const request = new Request('http://localhost:3000/api/contact', {
    method: 'POST',
    body,
    headers,
    duplex: 'half',
  } as RequestInit)
  assert.equal((await contact(request)).status, 400)
  assert.ok(sent < 70, `${sent} parts were read`)
})

test('the form accepts people and slows down everybody else', () => {
  const form = (fields: Record<string, string>) => {
    const data = new FormData()
    for (const [name, value] of Object.entries({
      name: 'Ana',
      email: 'ana@example.com',
      message: 'Hello there',
      ...fields,
    }))
      data.set(name, value)
    return data
  }
  assert.deepEqual(readMessage(form({ name: ' Ana\nBell ' })), {
    name: 'Ana Bell',
    email: 'ana@example.com',
    message: 'Hello there',
  })
  const wrong: Record<string, string>[] = [
    { email: 'ana' },
    { email: 'a@b.co\nBcc: c@d.co' },
    { message: 'Hi' },
    { name: '' },
    { message: 'x'.repeat(5001) },
  ]
  for (const fields of wrong) assert.equal(readMessage(form(fields)), null)
  assert.equal(looksAutomatic(form({})), false)
  assert.equal(looksAutomatic(form({ website: 'x' })), true)
  assert.equal(looksAutomatic(form({ took: '900' })), true)
  const now = Date.now()
  const results = Array.from({ length: 7 }, () => tooMany('192.0.2.1', now))
  assert.deepEqual(results, [false, false, false, false, false, true, true])
  assert.equal(tooMany('192.0.2.1', now + 11 * 60 * 1000), false)
})

// kit:niwa
test('offers from Niwa keep the price the shop charges', () => {
  const answer = (currency: string, prices: number[]) => ({
    store: { currency },
    products: prices.map((price, index) => ({
      id: `p${index}`,
      title: 'Bowl',
      price,
      url: 'https://shop.example/bowl',
      variant: { groupId: 'bowl' },
    })),
  })
  const price = (currency: string, ...prices: number[]) =>
    readOffers(answer(currency, prices), 'en')[0].price.replace(/\s/g, ' ')
  assert.equal(price('EUR', 3250), '€32.50')
  assert.equal(price('JPY', 1500), '¥1,500')
  // Intl alone would show 150,000 dinars here.
  assert.equal(price('RSD', 150000), 'RSD 1,500')
  assert.match(price('EUR', 2000, 3000), /^€20.*30$/)
  assert.deepEqual(
    readOffers(
      { store: { currency: 'EUR' }, products: [{ id: 'a', title: 'x', price: 1, url: 'javascript:alert(1)' }] },
      'en',
    ),
    [],
  )
})
// /kit:niwa
