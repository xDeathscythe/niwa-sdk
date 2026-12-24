import { createFileRoute } from '@tanstack/react-router'
import { projectId } from '../../sanity/project.ts'

export const Route = createFileRoute('/studio/$')({
  head: () => ({ meta: [{ title: 'Studio' }, { name: 'robots', content: 'noindex, nofollow' }] }),
  component: Studio,
})

/** src/client.ts starts the Studio in this element. */
function Studio() {
  if (projectId) return <div id="studio" />
  return <p style={{ font: '1rem system-ui', padding: '3rem' }}>Run “npm run setup” to connect a Sanity project.</p>
}
