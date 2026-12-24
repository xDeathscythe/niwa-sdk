import { defineHandler } from 'nuxt/server'
import { projectId } from '../../../sanity/project.ts'
import { program } from '../../client/address.ts'

// Not a Vue page: Nuxt adds the styles of the site to every page, and they would change the Studio.
export default defineHandler(() => {
  const body = projectId
    ? `<div id="studio" style="position: fixed; inset: 0"></div><script type="module" src="${program('studio').src}"></script>`
    : '<p style="font: 1rem system-ui; padding: 3rem">Run “npm run setup” to connect a Sanity project.</p>'
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Studio</title></head><body>${body}</body></html>`,
    { headers: { 'content-type': 'text/html; charset=utf-8' } },
  )
})
