import { draftMode } from 'next/headers'

async function stop() {
  ;(await draftMode()).disable()
  return new Response(null, { status: 303, headers: { location: '/' } })
}

// The Studio opens the address, the bar on the page sends a form.
export { stop as GET, stop as POST }
