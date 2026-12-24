import { createClient } from '@sanity/client'
import { apiVersion, dataset, projectId, studioPath } from '../../sanity/project.ts'

export const connected = Boolean(projectId)
/**
 * ponytail: one tag for all content. Every page shows links and the menu, so any publish can change any page.
 * Pages are made again when somebody opens them. With tens of thousands of pages, tag by type instead.
 */
export const contentTag = 'content'

export const client = createClient({
  projectId: projectId || 'demo',
  dataset,
  apiVersion,
  // The site has its own cache that the webhook clears. The Sanity CDN would be a second one it cannot clear.
  useCdn: false,
  perspective: 'published',
  token: process.env.SANITY_READ_TOKEN || undefined,
  stega: { studioUrl: studioPath },
  // Another address of the API, for a proxy or a test server.
  ...(process.env.SANITY_API_HOST && { apiHost: process.env.SANITY_API_HOST, useProjectHostname: false }),
})
