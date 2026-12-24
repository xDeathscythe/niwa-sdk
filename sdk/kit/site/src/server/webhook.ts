import { isValidSignature, SIGNATURE_HEADER_NAME } from '@sanity/webhook'

/**
 * Checks a message from Sanity and then clears the cache. Sanity sends it on publish, change and delete.
 * The filter in scripts/setup.mjs leaves out drafts and messages from the contact form.
 */
export async function revalidate(request: Request, clear: () => void | Promise<void>) {
  const secret = process.env.SANITY_WEBHOOK_SECRET
  if (!secret) return Response.json({ error: 'SANITY_WEBHOOK_SECRET is missing' }, { status: 503 })
  const body = await request.text()
  const signature = request.headers.get(SIGNATURE_HEADER_NAME)
  if (!signature || !(await isValidSignature(body, signature, secret).catch(() => false)))
    return Response.json({ error: 'Wrong signature' }, { status: 401 })
  await clear()
  return Response.json({ cleared: true })
}
