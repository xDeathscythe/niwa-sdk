// The browser code of every page. React is not here: the server has already made the HTML.
import './client/elements.ts'

// Only editors who look at drafts have this bar.
if (document.querySelector('.preview-bar')) void import('./client/preview.ts')
