import { defineEnableDraftMode } from 'next-sanity/draft-mode'
import { client } from '../../../../server/client.ts'

export const { GET } = defineEnableDraftMode({ client: client.withConfig({ token: process.env.SANITY_READ_TOKEN }) })
