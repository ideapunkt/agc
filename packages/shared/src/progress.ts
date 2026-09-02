export type ProgressLine = { t: string; text: string }

export type ProductionProgress = {
  phase: string
  percent: number
  etaSec: number | null
  startedAt: string
  updatedAt: string
  message: string
  lines: ProgressLine[]
}

/** Cola del worker (un solo slot). El cliente lo usa para no fingir que escribe el guión. */
export type ProductionQueue = {
  pendingAhead: number
  blocking: null | {
    videoId: string
    sameAccount: boolean
    claimedAt: string
    phase: string
  }
}

const MAX_LINES = 48

export function emptyProgress(): ProductionProgress {
  const now = new Date().toISOString()
  return {
    phase: 'queued',
    percent: 0,
    etaSec: null,
    startedAt: now,
    updatedAt: now,
    message: 'En cola',
    lines: [],
  }
}

export function appendProgress(
  prev: ProductionProgress | null | undefined,
  patch: {
    phase?: string
    percent?: number
    etaSec?: number | null
    message: string
    line?: string
  },
): ProductionProgress {
  const now = new Date().toISOString()
  const base = prev && prev.startedAt ? prev : emptyProgress()
  const lineText = patch.line ?? patch.message
  const last = base.lines[base.lines.length - 1]
  const lines =
    last?.text === lineText
      ? base.lines
      : [...base.lines, { t: now, text: lineText }].slice(-MAX_LINES)
  return {
    phase: patch.phase ?? base.phase,
    percent: Math.max(0, Math.min(100, patch.percent ?? base.percent)),
    etaSec: patch.etaSec === undefined ? base.etaSec : patch.etaSec,
    startedAt: base.startedAt,
    updatedAt: now,
    message: patch.message,
    lines,
  }
}

export function estimateVoiceRenderSec(sceneCount: number, durationSec = 45) {
  const tts = Math.max(1, sceneCount) * 12
  const render = Math.max(90, Math.round(durationSec * 4))
  return tts + render
}
