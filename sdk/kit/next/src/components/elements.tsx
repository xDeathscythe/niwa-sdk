'use client'

import { useEffect } from 'react'

export function Elements() {
  useEffect(() => {
    void import('../client/elements.ts')
  }, [])
  return null
}
