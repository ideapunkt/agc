'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

export function VideoProgressPoller({
  videoId,
  status,
}: {
  videoId: string
  status: string
}) {
  const router = useRouter()
  const active = !['ready', 'failed', 'awaiting_review'].includes(status)

  useEffect(() => {
    if (!active) return
    const id = window.setInterval(() => router.refresh(), 5000)
    return () => window.clearInterval(id)
  }, [active, router, videoId])

  return null
}
