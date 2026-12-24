// Until a Sanity project is connected, the same queries run on the seed file.
// `npm run dev` and `npm test` therefore work without an account.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { evaluate, parse } from 'groq-js'

type Doc = Record<string, unknown> & { _id: string }
let dataset: Doc[] | undefined

// The seed names images the way `sanity datasets import` expects: "image@file://./../../public/seed/x.png".
function readAsset(source: string) {
  const file = source.split('/').pop() as string
  const png = readFileSync(join(process.cwd(), 'public/seed', file))
  return {
    _id: `image-${file.replace('.png', '')}`,
    _type: 'sanity.imageAsset',
    url: `/seed/${file}`,
    metadata: { dimensions: { width: png.readUInt32BE(16), height: png.readUInt32BE(20) } },
  }
}

export function readSeed(): Doc[] {
  if (dataset) return dataset
  const assets = new Map<string, Doc>()
  const now = '2026-12-24T09:00:00Z'
  const docs = readFileSync(join(process.cwd(), 'sanity/seed/content.ndjson'), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((row) =>
      JSON.parse(row, (_, value) => {
        if (!value?._sanityAsset) return value
        const asset = readAsset(value._sanityAsset)
        assets.set(asset._id, asset)
        const { _sanityAsset, ...rest } = value
        return { ...rest, asset: { _type: 'reference', _ref: asset._id } }
      }),
    )
    .map((doc) => ({ _createdAt: now, _updatedAt: now, _rev: 'seed', ...doc }))
  dataset = [...docs, ...assets.values()]
  return dataset
}

export async function queryDemo<T>(query: string, params: Record<string, unknown>): Promise<T> {
  const value = await evaluate(parse(query, { params }), { dataset: readSeed(), params })
  return value.get() as Promise<T>
}
