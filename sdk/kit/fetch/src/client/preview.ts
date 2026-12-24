// Click-to-edit while an editor previews drafts in the Studio.
import { enableVisualEditing } from '@sanity/visual-editing/enable-visual-editing'

enableVisualEditing({
  // Every page is a new document, so the Studio only needs to know this address and to change it.
  history: {
    subscribe: (navigate) => {
      navigate({ type: 'push', title: document.title, url: location.pathname + location.search + location.hash })
      return () => {}
    },
    update: ({ type, url }) => {
      if (type === 'pop') history.back()
      else if (new URL(url, location.href).href !== location.href) location[type === 'push' ? 'assign' : 'replace'](url)
    },
  },
})
