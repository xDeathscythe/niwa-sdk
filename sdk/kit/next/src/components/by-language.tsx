'use client'

import { useParams } from 'next/navigation'
import type { ReactNode } from 'react'

export function ByLanguage({ views }: { views: Record<string, ReactNode> }) {
  return views[String(useParams().lang)] ?? Object.values(views)[0]
}
