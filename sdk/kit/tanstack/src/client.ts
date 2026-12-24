// The browser code of every page. It does not start React: the server has already made the HTML.
import './client/elements.ts'
import './styles.css'

// Only editors who look at drafts have this bar.
if (document.querySelector('.preview-bar')) void import('./client/preview.ts')
// The build leaves the Studio out until `npm run setup` has connected a project.
if (import.meta.env.STUDIO && document.getElementById('studio')) void import('./client/studio.ts')
