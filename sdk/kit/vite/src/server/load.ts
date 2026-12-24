// The one function that reads content.
// Answers stay in the memory of this process until the webhook clears them. Pages are made from them on
// every request, so preview, the password and the language always apply.
import { client, connected } from './client.ts'

const kept = new Map<string, { until: number; value: Promise<unknown> }>()
/** For articles with a future date: nothing is published at that moment, so no webhook comes. */
const hour = 3600

function remember<T>(key: string, seconds: number, make: () => Promise<T>): Promise<T> {
  const saved = kept.get(key)
  if (saved && saved.until > Date.now()) return saved.value as Promise<T>
  // The promise is kept, not its result: a publish in the meantime removes it, and visitors who come together wait for one query.
  const value = make()
  const entry = { until: Date.now() + seconds * 1000, value }
  kept.set(key, entry)
  const forget = () => {
    if (kept.get(key) === entry) kept.delete(key)
  }
  // Anybody can ask for pages that do not exist. Keeping those would fill the memory.
  value.then((result) => result === null && forget(), forget)
  return value
}

export async function load<T>(query: string, params: Record<string, unknown>, { draft = false } = {}): Promise<T> {
  if (!connected) return (await import('../../sanity/demo.ts')).queryDemo<T>(query, params)
  if (draft) return client.fetch<T>(query, params, { perspective: 'drafts', stega: true })
  return remember(query + JSON.stringify(params), hour, () => client.fetch<T>(query, params, { stega: false }))
}

/** JSON from another service, kept for some seconds. */
export const fetchJson = (url: string, seconds: number) =>
  remember(url, seconds, async () => {
    const answer = await fetch(url, { signal: AbortSignal.timeout(6000) })
    if (!answer.ok) throw Error(`${new URL(url).host} answered ${answer.status}`)
    return answer.json() as Promise<unknown>
  })

export const clearContent = () => kept.clear()
