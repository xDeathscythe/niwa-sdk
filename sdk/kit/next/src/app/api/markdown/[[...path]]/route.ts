import { markdown } from '../../../../server/files.ts'

type Context = { params: Promise<{ path?: string[] }> }

// src/proxy.ts sends /about.md and requests for text/markdown here.
// request.url still has the address the visitor asked for, so the path comes from the route.
export const GET = async (_: Request, { params }: Context) => markdown(`/${((await params).path ?? []).join('/')}`)
