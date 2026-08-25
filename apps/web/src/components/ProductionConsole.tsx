'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import type { ProductionProgress } from '@agc/shared'
import { videoModelShortLabel } from '@agc/shared/client'
import { RestartClipsButton } from '@/components/RestartClipsButton'

type StillSlot = { index: number; title: string; imageUrl: string; hasClip: boolean }

type Payload = {
  status: string
  stage: string
  review_gate: string
  slug: string
  progress: ProductionProgress
  stills?: StillSlot[]
  video_model?: string
}

const ACTIVE = new Set([
  'queued',
  'fetch',
  'script',
  'assets',
  'photos',
  'copy',
  'layout',
  'images',
  'ai_clips',
  'tts',
  'render',
])

export function ProductionConsole({
  videoId,
  status,
  videoModel,
  initialProgress,
}: {
  videoId: string
  status: string
  videoModel?: string
  initialProgress?: ProductionProgress | null
}) {
  const router = useRouter()
  const [payload, setPayload] = useState<Payload>({
    status,
    stage: status,
    review_gate: '',
    slug: '',
    progress: initialProgress || {
      phase: status,
      percent: 0,
      etaSec: status === 'tts' || status === 'render' ? 1200 : 40,
      startedAt: new Date(0).toISOString(),
      updatedAt: new Date(0).toISOString(),
      message: 'Procesando',
      lines: [],
    },
  })
  const [now, setNow] = useState<number | null>(null)
  const [pulse, setPulse] = useState(0)
  const scroller = useRef<HTMLDivElement>(null)
  const prevStatus = useRef(status)

  const running = ACTIVE.has(payload.status)

  useEffect(() => {
    const tick = () => {
      setNow(Date.now())
      setPulse((n) => n + 1)
    }
    tick()
    const id = window.setInterval(tick, 400)
    return () => window.clearInterval(id)
  }, [])

  useEffect(() => {
    if (!running) return
    let cancelled = false
    const poll = async () => {
      try {
        const res = await fetch(`/api/videos/${videoId}/progress`, { cache: 'no-store' })
        if (!res.ok || cancelled) return
        const data = (await res.json()) as Payload
        setPayload(data)
        if (!ACTIVE.has(data.status) && prevStatus.current !== data.status) {
          prevStatus.current = data.status
          router.refresh()
        }
      } catch {
        /* keep last frame */
      }
    }
    void poll()
    const id = window.setInterval(poll, 2500)
    return () => {
      cancelled = true
      window.clearInterval(id)
    }
  }, [running, router, videoId])

  useEffect(() => {
    const el = scroller.current
    if (!el) return
    el.scrollTop = el.scrollHeight
  }, [payload.progress.lines, pulse])

  if (!running && payload.status !== 'tts' && payload.status !== 'render') {
    if (!ACTIVE.has(status)) return null
  }

  const snapshot = Date.parse(payload.progress.updatedAt || payload.progress.startedAt)
  const clockNow = now ?? (Number.isFinite(snapshot) ? snapshot : 0)
  const eta = liveEta(payload.progress, clockNow)
  const elapsed = elapsedLabel(payload.progress.startedAt, clockNow)
  const spinner = now == null ? '·' : '|/-\\'[pulse % 4]
  const staleSec =
    Number.isFinite(snapshot) && snapshot > 0
      ? Math.max(0, Math.round((clockNow - snapshot) / 1000))
      : 0
  const modelKey = payload.video_model || videoModel || ''
  const modelLabel = videoModelShortLabel(modelKey)
  const liveLine = heartbeat(payload.progress, now == null ? 0 : pulse, staleSec, modelLabel)

  const phase = payload.progress.phase || payload.status
  const remotionHang = (payload.progress.lines || []).some((line) => /remotion/i.test(line.text))
  const stuckRemotion = phase === 'render' && remotionHang && staleSec >= 45
  const stills = payload.stills || []
  const showBoard = stills.length > 0 || phase === 'images' || phase === 'ai_clips'

  return (
    <section className="mt-8 overflow-hidden border border-line bg-[#0a0a0a]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">
            {phase} · en curso
          </p>
          <p className="mt-1 text-sm">{payload.progress.message}</p>
          {stuckRemotion ? (
            <div className="mt-3 space-y-2">
              <p className="max-w-xl text-sm text-primary">
                Esto es el encode viejo de Remotion, no ffmpeg. Los clips de Veo se conservan.
              </p>
              <RestartVoiceRenderButton videoId={videoId} />
            </div>
          ) : null}
        </div>
        <div className="text-right font-mono text-xs text-muted">
          <p>ETA {formatEta(eta)}</p>
          <p>elapsed {elapsed}</p>
        </div>
      </div>
      <div className="h-1.5 bg-bg">
        <div
          className="h-full bg-primary transition-[width] duration-700"
          style={{ width: `${Math.max(3, payload.progress.percent)}%` }}
        />
      </div>
      {showBoard ? <StillBoard stills={stills} phase={phase} pulse={pulse} /> : null}
      <div
        ref={scroller}
        className="max-h-56 overflow-auto px-4 py-3 font-mono text-[12px] leading-5 text-[#b7f7c5]"
      >
        {payload.progress.lines.length === 0 ? (
          <p className="text-muted">esperando worker…</p>
        ) : (
          payload.progress.lines.map((line, i) => (
            <p key={`${line.t}-${i}`}>
              <span className="text-[#5c7a63]">{clock(line.t)} </span>
              {line.text}
            </p>
          ))
        )}
        <p>
          <span className="text-[#5c7a63]">
            {clock(now == null ? payload.progress.updatedAt : new Date(now).toISOString())}{' '}
          </span>
          {spinner} {liveLine}
          <span className="ml-0.5 inline-block w-1.5 animate-pulse bg-[#b7f7c5]">&nbsp;</span>
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-2">
        <p className="font-mono text-[11px] text-muted">
          {phase === 'images'
            ? 'Cada still tarda 15–25 s. Las cajas se llenan al llegar. No recargues.'
            : phase === 'ai_clips'
              ? `${modelLabel} anima cada still (1–2 min por escena). Los personajes deben moverse, no solo la cámara.`
              : 'Voz + montaje ffmpeg suele tardar 2–6 min. El log avanza por escena; no recargues.'}
        </p>
        {phase === 'ai_clips' ? <RestartClipsButton videoId={videoId} compact /> : null}
        {stuckRemotion || (phase === 'render' && staleSec >= 90) ? (
          <RestartVoiceRenderButton videoId={videoId} />
        ) : null}
      </div>
    </section>
  )
}

function StillBoard({
  stills,
  phase,
  pulse,
}: {
  stills: StillSlot[]
  phase: string
  pulse: number
}) {
  const slots = stills.length
    ? stills
    : Array.from({ length: 5 }, (_, index) => ({
        index,
        title: `Escena ${index + 1}`,
        imageUrl: '',
        hasClip: false,
      }))
  const firstEmpty = slots.findIndex((slot) => !slot.imageUrl)

  return (
    <div className="border-b border-line px-4 py-4">
      <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.16em] text-accent">
        Storyboard · {slots.filter((slot) => slot.imageUrl).length}/{slots.length}
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {slots.map((slot, i) => {
          const current = !slot.imageUrl && i === firstEmpty && (phase === 'images' || phase === 'queued')
          return (
            <div
              key={slot.index}
              className={`relative overflow-hidden border ${
                current ? 'border-primary' : 'border-line'
              } bg-[#111]`}
            >
              {slot.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={slot.imageUrl}
                  alt={slot.title}
                  className="aspect-video w-full object-cover"
                />
              ) : (
                <div className="relative flex aspect-video items-center justify-center">
                  <span
                    className="absolute inset-x-0 h-px bg-primary/70"
                    style={{ top: `${12 + ((pulse * 7) % 76)}%` }}
                  />
                  <span className="font-mono text-[10px] text-muted">
                    {current ? 'generando…' : 'en cola'}
                  </span>
                </div>
              )}
              <p className="truncate px-2 py-1 font-mono text-[10px] text-muted">
                {slot.hasClip ? 'animada' : slot.title}
              </p>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function liveEta(progress: ProductionProgress, now: number) {
  if (progress.etaSec == null) return null
  const age = Math.max(0, (now - Date.parse(progress.updatedAt || progress.startedAt)) / 1000)
  return Math.max(0, Math.round(progress.etaSec - age))
}

function formatEta(sec: number | null) {
  if (sec == null) return '—'
  if (sec <= 5) return '< 10 s'
  const m = Math.floor(sec / 60)
  const s = sec % 60
  if (m <= 0) return `${s}s`
  return `${m} min ${String(s).padStart(2, '0')}s`
}

function elapsedLabel(startedAt: string, now: number) {
  const start = Date.parse(startedAt)
  if (!Number.isFinite(start) || start <= 0) return '0:00'
  const sec = Math.max(0, Math.round((now - start) / 1000))
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

function clock(iso: string) {
  const match = String(iso || '').match(/T(\d{2}:\d{2}:\d{2})/)
  return match?.[1] ?? '--:--:--'
}

function heartbeat(
  progress: ProductionProgress,
  pulse: number,
  staleSec: number,
  videoModelLabel: string,
) {
  const phase = progress.phase || ''
  if (phase === 'tts') {
    return ['elevenlabs streaming pcm…', 'alinea timestamps…', 'escribe scene-n.mp3…'][pulse % 3]
  }
  if (phase === 'render') {
    const remotionHang = (progress.lines || []).some((line) => /remotion/i.test(line.text))
    if (staleSec >= 45 && remotionHang) {
      return `encode Remotion colgado · ${staleSec}s · usá Montar ahora`
    }
    if (staleSec >= 45) {
      return `ffmpeg sin log nuevo · ${staleSec}s · último ${progress.percent}%`
    }
    return [
      `ffmpeg concat/overlay ${progress.percent}%`,
      'h264 ultrafast · una toma a la vez',
      'quema subtítulos + mux…',
    ][pulse % 3]
  }
  if (phase === 'assets') return 'descarga clip stock…'
  if (phase === 'images') return 'openrouter still…'
  if (phase === 'ai_clips') return `${videoModelLabel || 'video ia'} anima la still…`
  if (phase === 'script') return 'openrouter json…'
  if (phase === 'fetch') return 'readability + jina…'
  return 'worker tick'
}

function RestartVoiceRenderButton({ videoId }: { videoId: string }) {
  return (
    <form action={`/api/videos/${videoId}/reopen`} method="post">
      <input type="hidden" name="target" value="tts" />
      <button type="submit" className="bg-primary px-4 py-2 text-sm font-semibold text-white">
        Montar ahora
      </button>
    </form>
  )
}
