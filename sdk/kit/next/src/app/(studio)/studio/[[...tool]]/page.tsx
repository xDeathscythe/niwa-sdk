import { projectId } from '../../../../../sanity/project.ts'
import { Studio } from '../../../../components/studio.tsx'

export const dynamic = 'force-static'

export default function StudioPage() {
  if (!projectId)
    return <p style={{ font: '1rem system-ui', padding: '3rem' }}>Run “npm run setup” to connect a Sanity project.</p>
  return <Studio />
}
