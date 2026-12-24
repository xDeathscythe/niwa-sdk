// The one function that reads content.
// Answers stay in a cache until the webhook clears the "content" tag: the Runtime Cache on Vercel,
// the memory of the process on a server. Pages are made from it on every request, so preview, the
// password and the language always apply.
import { getCache } from '@vercel/functions'
import { client, connected, contentTag } from './client.ts'

const cache = getCache({ namespace: 'site' })
/** For articles with a future date: nothing is published at that moment, so no webhook comes. */
const hour = 3600

let cleared = 0

async function remember<T>(key: string, ttl: number, tags: string[], make: () => Promise<T>): Promise<T> {
  const saved = (await cache.get(key)) as { value: T } | null | undefined
  if (saved) return saved.value
  const before = cleared
  const value = await make()
  // An answer that was asked for before a publish can be old already. A page that does not exist is not
  // kept, or anybody could fill the memory with invented addresses.
  if (value !== null && before === cleared) await cache.set(key, { value }, { ttl, tags })
  return value
}

export async function load<T>(query: string, params: Record<string, unknown>, { draft = false } = {}): Promise<T> {
  if (!connected) return (await import('../../sanity/demo.ts')).queryDemo<T>(query, params)
  if (draft) return client.fetch<T>(query, params, { perspective: 'drafts', stega: true })
  return remember(query + JSON.stringify(params), hour, [contentTag], () =>
    client.fetch<T>(query, params, { stega: false }),
  )
}

/** JSON from another service, kept for some seconds. */
export const fetchJson = (url: string, seconds: number) =>
  remember(url, seconds, [], async () => {
    const answer = await fetch(url, { signal: AbortSignal.timeout(6000) })
    if (!answer.ok) throw Error(`${new URL(url).host} answered ${answer.status}`)
    return answer.json() as Promise<unknown>
  })

export function clearContent() {
  cleared++
  return cache.expireTag(contentTag)
}
