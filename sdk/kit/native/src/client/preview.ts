// Only an editor who looks at drafts loads this. It connects the page with Presentation in the Studio:
// a change there shows here, and a click on a part with `data-sanity` opens its field.
import { enableVisualEditing } from '@sanity/visual-editing/enable-visual-editing'

enableVisualEditing({
  refresh: async () => {
    const answer = await fetch(location.href)
    const fresh = new DOMParser().parseFromString(await answer.text(), 'text/html')
    for (const part of ['body > header', 'main', 'body > footer']) {
      const next = fresh.querySelector(part)
      if (next) document.querySelector(part)?.replaceWith(next)
    }
  },
})
