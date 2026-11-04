export type TranscriptWord = { text: string; startSec: number; endSec: number }

export type RecordingCue = {
  text: string
  startFrame: number
  endFrame: number
  words: { text: string; startFrame: number; endFrame: number }[]
}

const MAX_WORDS = 7
const MAX_GAP_SEC = 0.6

/**
 * Agrupa las palabras de la transcripción en subtítulos de hasta 7 palabras: corta en pausas de más de
 * 0,6 s o al terminar una frase. Cada cuña lleva sus palabras con fotogramas absolutos del video, que es
 * lo que `OverlayVideo` necesita para resaltar la palabra activa.
 */
export function wordsToCues(words: TranscriptWord[], fps: number): RecordingCue[] {
  const cues: RecordingCue[] = []
  let current: TranscriptWord[] = []
  const flush = () => {
    if (!current.length) return
    const startFrame = Math.round(current[0]!.startSec * fps)
    const endFrame = Math.max(startFrame + 1, Math.round(current[current.length - 1]!.endSec * fps))
    cues.push({
      text: current.map((w) => w.text).join(' '),
      startFrame,
      endFrame,
      words: current.map((w) => ({
        text: w.text,
        startFrame: Math.round(w.startSec * fps),
        endFrame: Math.max(Math.round(w.startSec * fps) + 1, Math.round(w.endSec * fps)),
      })),
    })
    current = []
  }
  for (const word of words) {
    const prev = current[current.length - 1]
    if (prev && word.startSec - prev.endSec > MAX_GAP_SEC) flush()
    current.push(word)
    if (/[.!?…]$/.test(word.text) || current.length >= MAX_WORDS) flush()
  }
  flush()
  // Una cuña no debe pisar a la siguiente: se recorta a su inicio.
  for (let i = 0; i < cues.length - 1; i++) {
    const next = cues[i + 1]!
    if (cues[i]!.endFrame > next.startFrame) cues[i]!.endFrame = Math.max(cues[i]!.startFrame + 1, next.startFrame)
  }
  return cues
}

const pad = (n: number, size = 2) => String(n).padStart(size, '0')

function srtTime(frame: number, fps: number) {
  const ms = Math.round((frame / fps) * 1000)
  const h = Math.floor(ms / 3_600_000)
  const m = Math.floor((ms % 3_600_000) / 60_000)
  const s = Math.floor((ms % 60_000) / 1000)
  return `${pad(h)}:${pad(m)}:${pad(s)},${pad(ms % 1000, 3)}`
}

export function cuesToSrt(cues: RecordingCue[], fps: number): string {
  return (
    cues
      .map((cue, i) => `${i + 1}\n${srtTime(cue.startFrame, fps)} --> ${srtTime(cue.endFrame, fps)}\n${cue.text}\n`)
      .join('\n') || ''
  )
}
