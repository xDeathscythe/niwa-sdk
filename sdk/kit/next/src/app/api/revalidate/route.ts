import { revalidateTag } from 'next/cache'
import { contentTag } from '../../../server/client.ts'
import { revalidate } from '../../../server/webhook.ts'

// { expire: 0 }: the next visitor waits for the new page and never sees the old one.
export const POST = (request: Request) => revalidate(request, () => revalidateTag(contentTag, { expire: 0 }))
