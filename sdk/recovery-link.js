// The classic script may run in <head>, before the widget can mount.
// Keep the fragment in memory only until the first connected widget claims it.
let pending
export function captureCartLink() {
  const fragment = new URLSearchParams(location.hash.slice(1))
  const tokens = fragment.getAll('niwa_cart')
  if (!tokens.length) return
  const rest = location.hash.slice(1).split('&').filter(part => !new URLSearchParams(part).has('niwa_cart')).join('&')
  const clean = location.pathname + location.search + (rest ? '#' + rest : '')
  try { history.replaceState(history.state,'',location.origin + clean) }
  catch { location.replace(location.origin + clean); return }
  pending = tokens.length === 1 && /^[A-Za-z0-9_-]{43}$/.test(tokens[0]) ? tokens[0] : ''
}

export const restoringCart=()=>pending!==undefined

export function takeCartLink() {
  const token = pending
  pending = undefined
  return token
}
