import { projectId } from '../../sanity/project.ts'

export const meta = () => [{ title: 'Studio' }, { name: 'robots', content: 'noindex, nofollow' }]

/** src/entry.client.ts starts the Studio in this element. */
export default function Studio() {
  if (projectId) return <div id="studio" />
  return <p style={{ font: '1rem system-ui', padding: '3rem' }}>Run “npm run setup” to connect a Sanity project.</p>
}
