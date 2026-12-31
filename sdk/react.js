'use client'

import {endpoint} from './api.js'
import {useEffect,useRef,createElement} from 'react'
import {mountNiwa} from './index.js'

const calls = ['read','add','update','remove','checkout']
// A parent usually writes `cart`, `onBook`, `labels` and `measurement` inline, so they are new objects on every render.
// Functions are read from the latest render, and data counts by its content. Only a real change mounts the chat again,
// and then it continues the same conversation.
export function Niwa({base, store, locale, consent, analyticsConsent, sessionStorage, target, product, labels, onBook, measurement, cart}) {
  const latest = useRef({}), mounted = useRef(null)
  const words = JSON.stringify(labels), ids = JSON.stringify(measurement)
  const connected = cart ? calls.filter(name => typeof cart[name] === 'function').join() : null
  const books = typeof onBook === 'function'
  useEffect(() => {latest.current = {cart, onBook}})
  useEffect(() => {
    const widget = mountNiwa({base, store, locale, consent, analyticsConsent, sessionStorage, target, product,
      labels: words && JSON.parse(words), measurement: ids && JSON.parse(ids),
      onBook: books ? (...args) => latest.current.onBook?.(...args) : undefined,
      cart: connected === null ? undefined : {
        get recovery(){return latest.current.cart?.recovery},
        ...Object.fromEntries(connected.split(',').filter(Boolean)
          .map(name => [name, (...args) => latest.current.cart[name](...args)]))}})
    mounted.current = {widget, product}
    return () => {
      mounted.current = null
      widget.destroy(true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the next effect follows `product` without mounting again
  }, [base, store, locale, consent, analyticsConsent, sessionStorage, target, words, ids, connected, books])
  useEffect(() => {
    if (!mounted.current || mounted.current.product === product) return
    mounted.current.product = product
    mounted.current.widget.setProduct(product)
  }, [product])
  return null
}

export function NiwaDashboard({base, store, title='Niwa', height=900, page='commerce',tab=''}) {
  const origin = new URL(endpoint({base,store})).origin
  const commerce=page==='commerce'
  if(!/^[a-z]+$/.test(page) || tab && !(commerce?/^[a-z]{1,16}$/:/^\d+(?:~[\w-]{1,24})?$/).test(tab))
    throw new TypeError('Choose a dashboard section and tab')
  const src=origin+(commerce?'/dashboard/'+store:'/app/'+page+'?store='+store)+(tab?'#'+(commerce?'':page+'/')+tab:'')
  return createElement('iframe',{src,title,height,width:'100%',
    style:{border:0},referrerPolicy:'no-referrer'})
}
