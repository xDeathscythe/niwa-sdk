// Use the original Niwa product grid and its detail panel in catalog mode.
const catalog = new Map()

function localPage(value) {
  if (!value || !URL.canParse(value, location.origin)) return ''
  const page = new URL(value, location.origin)
  return page.origin === location.origin && !page.username && !page.password ? page.href : ''
}

export function nativeCards(products = []) {
  const cards = []
  for (const item of products) {
    const url = localPage(item.url)
    const image = localPage(item.image)
    if (!url || !image || !/^[a-z0-9][a-z0-9_-]{0,62}$/i.test(item.id) || Object.hasOwn(Object.prototype, item.id)) continue
    const card = {
      id: item.id, name: item.title, short_desc: item.description,
      price: item.priceLabel.replaceAll('&', '&amp;').replaceAll('<', '&lt;'),
      url, image, purchasable: false,
    }
    catalog.set(item.id, card)
    cards.push(card)
  }
  return cards
}

export const nativeProduct = id => catalog.get(id)

export function bindNativeCards(widget, onBook) {
  function book(event) {
    const button = event.target.closest('.niwa-product-focus__action--primary')
    if (!button || !onBook) return
    const focus = button.closest('.niwa-product-focus')
    const id = focus?.querySelector('.niwa-product-focus__favorite')?.dataset.niwaWishlistId
    const product = nativeProduct(id)
    if (!product) return
    // Capture before the native panel follows its detail link. The image still opens that page.
    event.preventDefault()
    event.stopPropagation()
    const close = focus.querySelector('.niwa-product-focus__close')
    if (close?.dataset.productAction === 'panel-close') close.click()
    close?.click()
    onBook(product)
  }
  widget.addEventListener('click', book, true)
  return () => {
    widget.removeEventListener('click', book, true)
    catalog.clear()
  }
}
