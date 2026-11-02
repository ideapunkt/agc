import type PocketBase from 'pocketbase'

export type RenderMetric = {
  accountId?: string
  videoId: string
  engine: 'remotion' | 'ffmpeg'
  ok: boolean
  /** Remotion falló y el video salió por ffmpeg. */
  fallback: boolean
  attempts: number
  seconds: number
  videoSeconds: number
  scenes: number
  mp4Mb: number
  orientation: string
  visualMode: string
  look: string
  error?: string
}

/** Guarda la métrica de un montaje. Es un extra: si falla (p. ej. sin migración 018) no rompe el job. */
export async function recordRenderMetric(pb: PocketBase, metric: RenderMetric) {
  try {
    await pb.collection('render_metrics').create({
      account: metric.accountId || undefined,
      video: metric.videoId,
      engine: metric.engine,
      ok: metric.ok,
      fallback: metric.fallback,
      attempts: metric.attempts,
      seconds: Math.round(metric.seconds * 10) / 10,
      video_seconds: Math.round(metric.videoSeconds * 10) / 10,
      scenes: metric.scenes,
      mp4_mb: metric.mp4Mb,
      orientation: metric.orientation,
      visual_mode: metric.visualMode,
      look: metric.look,
      error: (metric.error || '').slice(0, 400),
    })
  } catch (err) {
    console.warn('métrica de render omitida:', err instanceof Error ? err.message : err)
  }
}

export type RenderStats = {
  total: number
  ok: number
  failed: number
  fallbacks: number
  fallbackRate: number
  retried: number
  avgSeconds: number
  /** Segundos de render por cada segundo de video final (menor es mejor). */
  secondsPerVideoSecond: number
  groups: { key: string; total: number; avgSeconds: number; failed: number }[]
}

/** Resumen de los montajes de los últimos `days` días, agrupado por motor, modo y orientación. */
export async function renderStats(pb: PocketBase, days = 7): Promise<RenderStats> {
  const since = new Date(Date.now() - days * 86_400_000).toISOString().replace('T', ' ')
  const rows = await pb.collection('render_metrics').getFullList({ filter: `created >= "${since}"`, sort: '-created' })
  const num = (value: unknown) => Number(value) || 0
  const okRows = rows.filter((row) => row.ok)
  const groups = new Map<string, { total: number; seconds: number; failed: number }>()
  for (const row of rows) {
    const key = `${row.engine} · ${row.visual_mode || 'stock'} · ${row.orientation || '?'}`
    const group = groups.get(key) || { total: 0, seconds: 0, failed: 0 }
    group.total += 1
    group.seconds += num(row.seconds)
    if (!row.ok) group.failed += 1
    groups.set(key, group)
  }
  const sumSeconds = okRows.reduce((sum, row) => sum + num(row.seconds), 0)
  const sumVideo = okRows.reduce((sum, row) => sum + num(row.video_seconds), 0)
  const fallbacks = rows.filter((row) => row.fallback).length
  return {
    total: rows.length,
    ok: okRows.length,
    failed: rows.length - okRows.length,
    fallbacks,
    fallbackRate: rows.length ? Math.round((fallbacks / rows.length) * 1000) / 10 : 0,
    retried: rows.filter((row) => num(row.attempts) > 1).length,
    avgSeconds: okRows.length ? Math.round((sumSeconds / okRows.length) * 10) / 10 : 0,
    secondsPerVideoSecond: sumVideo ? Math.round((sumSeconds / sumVideo) * 100) / 100 : 0,
    groups: [...groups.entries()]
      .map(([key, g]) => ({ key, total: g.total, avgSeconds: Math.round((g.seconds / g.total) * 10) / 10, failed: g.failed }))
      .sort((a, b) => b.total - a.total),
  }
}
