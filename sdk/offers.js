import {priceLabel} from './api.js'
import {orderable} from './availability.js'
import {languageTag} from './language-tag.js'

// A host page passes its own words. English is enough for the few that forget one.
const words={options:'Choose options',select:'Choose',download:'Download',available:'In stock',out:'Sold out',details:'View at store',book:'Find a time',view:'View details',add:'Add to cart'}

// One catalog may contain unrelated offers with identical titles. Only IDs link them.
export function groupOffers(offers) {
  const groups = new Map()
  for (const offer of offers) {
    const key = offer.variant ? offer.storeId + '/' + offer.variant.groupId : offer
    if (!groups.has(key)) groups.set(key,[])
    groups.get(key).push(offer)
  }
  return [...groups.values()]
}

export function offerName(offer) {
  const choices = offer.variant?.options.map(o => o.name + ' · ' + o.value)
  return choices ? offer.title + ' (' + choices.join(', ') + ')' : offer.title
}

function webUrl(raw,base) {
  if (!raw || !URL.canParse(raw,base)) return ''
  const url = new URL(raw,base)
  return !url.username && !url.password && (url.protocol === 'https:' || url.origin === new URL(base).origin) ? url.href : ''
}

// Walk the merchant's axes in order. Never prefill a sibling when an earlier choice changes.
function picker(offers,selected,prompt,render) {
  const box = document.createElement('fieldset')
  box.className = 'variants'
  box.setAttribute('aria-label',offers[0].title)
  const controls = offers[0].variant.options.map(({name}) => {
    const label = document.createElement('label')
    const select = document.createElement('select')
    select.setAttribute('aria-label',name)
    label.append(document.createTextNode(name),select)
    box.append(label)
    return {select,name}
  })
  const value = (item,name) => item.variant.options.find(o => o.name === name)?.value
  function update(start,initial) {
    let matches = offers
    for (const [index,{name,select}] of controls.entries()) {
      if (index >= start) {
        select.replaceChildren(new Option(prompt,''))
        select.disabled = !matches.length
        for (const option of new Set(matches.map(item => value(item,name))))
          select.add(new Option(option,option))
        if (initial) select.value = value(initial,name)
      }
      matches = select.value ? matches.filter(item => value(item,name) === select.value) : []
    }
    render(matches.length === 1 ? matches[0] : null, !initial)
  }
  controls.forEach(({select},index) => {select.onchange = () => update(index+1)})
  update(0,selected)
  return box
}

export function offerCard(offers,{base,locale:tag,selectedId,copy=words,formats,siteCart,onView,onAdd,onBook,onSelect}) {
  const locale=tag && languageTag(tag)
  const first = offers[0]
  const card = document.createElement(onView ? 'article' : 'div')
  card.className = 'card'
  const image = document.createElement('img')
  image.loading = 'lazy'
  image.referrerPolicy = 'no-referrer'
  const title = document.createElement(onView ? 'h2' : 'strong')
  const description = document.createElement('p')
  const facts = document.createElement('div')
  facts.className = 'facts'
  facts.role = 'status'
  const row = document.createElement('div')
  row.className = 'row'
  const amount = document.createElement('strong')
  amount.className = 'price'
  row.append(amount)
  card.append(image,title,description)
  function render(item,changed) {
    const src = webUrl((item || first).image,base)
    image.alt = (item || first).imageAlt || ''
    image.hidden = !src
    if (src) image.src = src
    else image.removeAttribute('src')
    description.textContent = (item || first).description || ''
    title.textContent = (item || first).title
    const link = document.createElement('a')
    const href = webUrl(item?.url,base)
    if (href) {
      link.href = href
      link.rel = 'noreferrer'
    }
    amount.textContent = item ? priceLabel(item,locale) : copy.options
    const type=item && formats?.find(f=>f.productId===item.id)
    if(type)amount.textContent+=type.interval?' / '+new Intl.NumberFormat(locale,{style:'unit',unit:type.interval,unitDisplay:'long'}).format(1):' · '+copy.download
    amount.hidden = false
    facts.textContent = ''
    row.replaceChildren(amount)
    if (changed) onSelect?.(item)
    if (!item) return
    const imported = item.source && item.source !== 'native' && !siteCart
    if (item.variant) {
      const quantity = !imported && item.stock > 0 ? new Intl.NumberFormat(locale).format(item.stock) : ''
      const sku = item.variant.sku ? 'SKU ' + item.variant.sku : ''
      facts.textContent = [amount.textContent,item.stock > 0 ? copy.available : orderable(item) ? copy.backorder : copy.out,quantity,sku].filter(Boolean).join(' · ')
      amount.hidden = true
      if (href && !imported) {
        link.textContent = item.title
        title.replaceChildren(link)
      }
    }
    const action = document.createElement('button')
    action.type = 'button'
    if (imported) {
      if (href) {
        link.textContent = copy.details
        row.append(link)
      }
    } else if (item.kind === 'product' && !orderable(item)) {
      if (!item.variant) row.append(document.createTextNode(copy.out))
    } else if (onView || item.kind === 'service' || onAdd) {
      const service = item.kind === 'service'
      action.textContent = service ? copy.book : onView ? copy.view : copy.add
      action.onclick = () => (onView || (service ? onBook : onAdd))(item)
      row.append(action)
    }
  }
  if (first.variant) {
    const controls = picker(offers,offers.find(item => item.id === selectedId),copy.select,render)
    card.append(controls)
  } else render(first,false)
  card.append(facts,row)
  return card
}
