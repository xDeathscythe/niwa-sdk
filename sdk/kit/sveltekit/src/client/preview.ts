// Click-to-edit for editors, loaded only in a preview.
import { enableVisualEditing } from '@sanity/visual-editing'

/** Puts the new content into the open page, so the editor keeps the place on it. */
async function refresh() {
  const answer = await fetch(location.href)
  const next = new DOMParser().parseFromString(await answer.text(), 'text/html')
  for (const name of ['body > header', 'main', 'body > footer']) {
    const [old, made] = [document.querySelector(name), next.querySelector(name)]
    // The page has another form now, for example because it was deleted.
    if (!old || !made) return location.reload()
    old.replaceWith(document.adoptNode(made))
  }
}

enableVisualEditing({
  refresh,
  history: {
    subscribe: (navigate) => {
      navigate({ type: 'replace', url: location.pathname + location.search })
      return () => {}
    },
    update: ({ type, url }) => {
      if (type === 'pop') history.back()
      else location[type === 'push' ? 'assign' : 'replace'](url)
    },
  },
})
