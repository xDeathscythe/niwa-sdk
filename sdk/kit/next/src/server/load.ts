// The one function that reads content. Next.js keeps the answers in its data cache until the
// webhook expires the "content" tag. Pages made from them are cached the same way.
import { client, connected, contentTag } from './client.ts'

export async function load<T>(query: string, params: Record<string, unknown>, { draft = false } = {}): Promise<T> {
  if (!connected) return (await import('../../sanity/demo.ts')).queryDemo<T>(query, params)
  if (draft) return client.fetch<T>(query, params, { perspective: 'drafts', stega: true, cache: 'no-store' })
  return client.fetch<T>(query, params, {
    stega: false,
    // The hour is for articles with a future date: nothing is published at that moment, so no webhook comes.
    next: { tags: [contentTag], revalidate: 3600 },
  })
}

/** JSON from another service, kept for some seconds. */
export async function fetchJson(url: string, seconds: number): Promise<unknown> {
  const answer = await fetch(url, { signal: AbortSignal.timeout(6000), next: { revalidate: seconds } })
  if (!answer.ok) throw Error(`${new URL(url).host} answered ${answer.status}`)
  return answer.json()
}
