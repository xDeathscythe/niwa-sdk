// Niwa: the chat on every page and, in the "offers" section, the live catalog.
import { fetchJson } from './load.ts'

const store = process.env.NIWA_STORE
const base = process.env.NIWA_BASE || 'https://hub.niwachat.com'

export const niwaScript = store ? { src: `${base}/embed.js`, store } : null

export type Offer = {
  id: string
  title: string
  description?: string
  price: string
  image?: string
  alt: string
  url: string
}
type Product = {
  id: string
  title: string
  description?: string
  price: number
  image?: string
  imageAlt?: string
  url?: string
  variant?: { groupId: string }
}

/** Public offers of the store, or null when Niwa does not answer. The page is made either way. */
export async function getOffers(language: string, count: number): Promise<Offer[] | null> {
  if (!store) return null
  try {
    // Five minutes: prices change without a publish in Sanity.
    const answer = (await fetchJson(`${base}/api/stores/${store}`, 300)) as Catalog
    return readOffers(answer, language).slice(0, count)
  } catch (error) {
    console.warn('Niwa offers:', (error as Error).message)
    return null
  }
}

// Niwa keeps amounts in the unit that Stripe charges. Browsers disagree with it for some currencies
// (they write RSD without decimals), so the number of decimals is never taken from Intl.
const noDecimals = new Set('BIF CLP DJF GNF JPY KMF KRW MGA PYG RWF VND VUV XAF XOF XPF'.split(' '))
const threeDecimals = new Set('BHD IQD JOD KWD LYD OMR TND'.split(' '))
const digits = (currency: string) => (noDecimals.has(currency) ? 0 : threeDecimals.has(currency) ? 3 : 2)

function priceOf(amounts: number[], currency: string, language: string) {
  const unit = 10 ** digits(currency)
  const places = amounts.every((amount) => amount % unit === 0) ? 0 : digits(currency)
  const format = new Intl.NumberFormat(language, {
    style: 'currency',
    currency,
    minimumFractionDigits: places,
    maximumFractionDigits: places,
  })
  const [low, high] = [Math.min(...amounts) / unit, Math.max(...amounts) / unit]
  return low === high ? format.format(low) : format.formatRange(low, high)
}

export type Catalog = { store?: { currency?: string }; products?: Product[] }

/** Variants of one product become one card with the range of their prices. */
export function readOffers({ store: merchant, products = [] }: Catalog, language: string): Offer[] {
  const currency = merchant?.currency
  if (!currency) return []
  const groups = Map.groupBy(products, (item) => item.variant?.groupId ?? item.id)
  return [...groups.values()].flatMap((items) => {
    const [first] = items
    const local = first.url?.startsWith('http://localhost') || first.url?.startsWith('http://127.0.0.1')
    if (!first.url || !URL.canParse(first.url) || !(first.url.startsWith('https://') || local)) return []
    return [
      {
        id: first.id,
        title: first.title,
        description: first.description,
        image: first.image || undefined,
        alt: first.imageAlt ?? '',
        url: first.url,
        price: priceOf(
          items.map((item) => item.price),
          currency,
          language,
        ),
      },
    ]
  })
}
