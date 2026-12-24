// The contact form: checks, then saves the message in Sanity and sends an email.
import { randomUUID } from 'node:crypto'
import { languageIds } from '../../sanity/languages.ts'
import { words } from '../i18n/index.ts'
import { client, connected } from './client.ts'

type Outcome = 'formSent' | 'formInvalid' | 'formTooMany' | 'formFailed'
const status: Record<Outcome, number> = { formSent: 200, formInvalid: 400, formTooMany: 429, formFailed: 502 }

const windowMs = 10 * 60 * 1000
const perWindow = 5
const seen = new Map<string, number[]>()
/** ponytail: counts inside one server process. With many instances add a rule in the firewall of the host. */
export function tooMany(address: string, now = Date.now()) {
  if (seen.size > 5000) seen.clear()
  const recent = (seen.get(address) ?? []).filter((time) => now - time < windowMs)
  seen.set(address, [...recent, now])
  return recent.length >= perWindow
}

export function readMessage(form: FormData) {
  const field = (name: string, max: number) => {
    const value = form.get(name)
    return typeof value === 'string' && value.length <= max ? value.trim() : ''
  }
  const name = field('name', 120).replace(/\s+/g, ' ')
  const email = field('email', 254)
  const message = field('message', 5000)
  if (!name || message.length < 5 || !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email)) return null
  return { name, email, message }
}

/** People leave the hidden field empty and need longer than two seconds. */
export const looksAutomatic = (form: FormData) =>
  Boolean(form.get('website')) || (form.has('took') && Number(form.get('took')) < 2000)

async function turnstile(form: FormData, address: string) {
  const secret = process.env.TURNSTILE_SECRET_KEY
  if (!secret) return true
  const body = new URLSearchParams({
    secret,
    response: String(form.get('cf-turnstile-response') ?? ''),
    remoteip: address,
  })
  const answer = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body,
    signal: AbortSignal.timeout(8000),
  })
  return ((await answer.json()) as { success?: boolean }).success === true
}

type Message = NonNullable<ReturnType<typeof readMessage>> & { page: string; language: string }

async function save(message: Message) {
  const token = process.env.SANITY_WRITE_TOKEN
  if (!connected || !token) return false
  // The dot in the ID keeps the message private, also in a public dataset.
  await client
    .withConfig({ token, stega: false })
    .create({ _id: `submission.${randomUUID()}`, _type: 'submission', ...message })
  return true
}

async function mail({ name, email, message, page }: Message) {
  const { RESEND_API_KEY: key, CONTACT_FROM: from, CONTACT_TO: to } = process.env
  if (!key || !from || !to) return false
  const answer = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      from,
      to: [to],
      reply_to: email,
      subject: `${name} (${page})`,
      text: `${message}\n\n${name}\n${email}`,
    }),
    signal: AbortSignal.timeout(8000),
  })
  if (!answer.ok) throw Error(`Resend answered ${answer.status}`)
  return true
}

async function deliver(message: Message): Promise<Outcome> {
  const results = await Promise.allSettled([save(message), mail(message)])
  for (const result of results) if (result.status === 'rejected') console.error('Contact form:', result.reason?.message)
  if (results.some((result) => result.status === 'fulfilled' && result.value)) return 'formSent'
  if (process.env.NODE_ENV === 'development' && results.every((result) => result.status === 'fulfilled')) {
    console.info('Contact form works. Connect Sanity or Resend to receive messages (see .env.example).')
    return 'formSent'
  }
  // A message nobody receives must not look sent.
  console.error('Contact form: set SANITY_WRITE_TOKEN, or RESEND_API_KEY with CONTACT_FROM and CONTACT_TO.')
  return 'formFailed'
}

const sameSite = (request: Request) => {
  const from = request.headers.get('origin')
  if (!from) return false
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host')
  return URL.canParse(from) && new URL(from).host === host
}

// Without JavaScript a browser sends up to nine bytes for one letter, and a message has 5,000.
const maxBytes = 60_000
/** The size counts while the body arrives, because the header can be missing or wrong. */
async function readForm(request: Request) {
  const parts: Uint8Array<ArrayBuffer>[] = []
  let size = 0
  const reader = request.body?.getReader()
  for (let next = await reader?.read(); next && !next.done; next = await reader?.read()) {
    size += next.value.length
    if (size > maxBytes) {
      await reader?.cancel()
      return null
    }
    parts.push(next.value)
  }
  const type = request.headers.get('content-type') ?? ''
  return new Response(new Blob(parts), { headers: { 'content-type': type } }).formData().catch(() => null)
}

export async function contact(request: Request): Promise<Response> {
  // Read before any refusal: a connection with an unread body breaks, and the browser never sees the answer.
  const form = await readForm(request)
  if (!sameSite(request)) return new Response('Not allowed', { status: 403 })
  if (!form) return new Response('Not allowed', { status: 400 })
  const asked = String(form.get('language') ?? '')
  const language = languageIds.includes(asked) ? asked : languageIds[0]
  const from = String(form.get('page') ?? '')
  const page = /^\/(?!\/)[^\s?#\\]{0,300}$/.test(from) ? from : '/'
  const address = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown'
  const message = readMessage(form)

  let outcome: Outcome
  if (!message) outcome = 'formInvalid'
  // A bot learns nothing from the answer.
  else if (looksAutomatic(form)) outcome = 'formSent'
  else if (tooMany(address)) outcome = 'formTooMany'
  else {
    const human = await turnstile(form, address).catch(() => false)
    outcome = human ? await deliver({ ...message, page, language }) : 'formFailed'
  }
  if (request.headers.get('accept')?.includes('application/json'))
    return Response.json(
      { sent: outcome === 'formSent', message: words(language)[outcome] },
      { status: status[outcome], headers: { 'cache-control': 'no-store' } },
    )
  // Without JavaScript the browser goes back to the page, which shows the matching sentence.
  return new Response(null, {
    status: 303,
    headers: { location: `${encodeURI(page)}#${outcome}`, 'cache-control': 'no-store' },
  })
}
