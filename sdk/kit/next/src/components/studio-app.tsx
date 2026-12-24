'use client'

import { NextStudio } from 'next-sanity/studio/client-component'
import config from '../../sanity.config.ts'

export default function StudioApp() {
  return <NextStudio config={config} />
}
