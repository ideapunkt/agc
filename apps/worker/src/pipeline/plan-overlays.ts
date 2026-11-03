import { normalizeOverlays, OVERLAY_ANCHORS, OVERLAY_TYPES, type OverlaySpec } from '@agc/shared'
import { isJobStoppedError } from './common.js'
import { chatJson } from './openrouter.js'
import { normalizeMotionScene, SCENE_TYPE_DOCS } from './script-motion.js'

export type TranscriptWord = { text: string; startSec: number; endSec: number }

const stamp = (sec: number) => `${Math.floor(sec / 60)}:${(sec % 60).toFixed(1).padStart(4, '0')}`

/**
 * Transcripción en líneas con tiempo (`[0:03.2–0:06.8] texto`) para el modelo: corta en pausas de más de
 * 0,6 s, en final de frase o a las 14 palabras, para que cada línea sea un momento al que anclar un gráfico.
 */
export function transcriptLines(words: TranscriptWord[]): string[] {
  const lines: string[] = []
  let current: TranscriptWord[] = []
  const flush = () => {
    if (!current.length) return
    lines.push(`[${stamp(current[0]!.startSec)}–${stamp(current[current.length - 1]!.endSec)}] ${current.map((w) => w.text).join(' ')}`)
    current = []
  }
  for (const word of words) {
    const prev = current[current.length - 1]
    if (prev && word.startSec - prev.endSec > 0.6) flush()
    current.push(word)
    if (/[.!?…]$/.test(word.text) || current.length >= 14) flush()
  }
  flush()
  return lines
}

/**
 * Convierte lo que devuelve el modelo en overlays válidos. Los datos de cada tipo pasan por el mismo
 * saneado que las escenas; si el tipo pedido no se sostiene (por ejemplo una cifra sin valor), el overlay
 * se descarta en vez de degradarse a un título que nadie pidió.
 */
export function sanitizePlannedOverlays(raw: unknown, totalSec: number): OverlaySpec[] {
  if (!Array.isArray(raw)) return []
  const rows: unknown[] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const row = item as Record<string, unknown>
    const type = String(row.type || '')
    if (!(OVERLAY_TYPES as string[]).includes(type)) continue
    const scene = normalizeMotionScene({ narration: '', type: type as never, label: String(row.label || ''), data: (row.data as Record<string, unknown>) || {} }, '')
    if (scene.type !== type) continue
    rows.push({
      startSec: Number(row.startSec),
      endSec: Number(row.endSec),
      type,
      label: scene.label,
      data: scene.data,
      anchor: (OVERLAY_ANCHORS as readonly string[]).includes(String(row.anchor)) ? row.anchor : undefined,
    })
  }
  return normalizeOverlays(rows, totalSec)
}

/** Un overlay cada ~4 s como máximo: más sería ruido encima de una persona hablando. */
export function maxOverlays(totalSec: number) {
  return Math.max(1, Math.round(totalSec / 4))
}

/** Pide al LLM los momentos de la transcripción que merecen un gráfico, y dónde ponerlo. */
export async function planOverlays(input: {
  words: TranscriptWord[]
  totalSec: number
  language: string
  vertical: boolean
}): Promise<OverlaySpec[]> {
  const lines = transcriptLines(input.words)
  if (!lines.length) return []
  const types = OVERLAY_TYPES.join(', ')
  const prompt = `Eres director de motion graphics para un video de una persona hablando a cámara (${input.vertical ? 'vertical 9:16' : 'horizontal 16:9'}, ${input.totalSec.toFixed(0)} s). Decide qué momentos de lo que dice llevan un gráfico encima.

${SCENE_TYPE_DOCS}
Solo se pueden usar estos tipos como gráfico: ${types}.

Transcripción con tiempos:
${lines.join('\n')}

Reglas:
- Como máximo ${maxOverlays(input.totalSec)} gráficos, cada uno de 1,5 a 4 s, que empiece cuando la persona dice lo que ilustra.
- Solo cuando haya algo concreto que mostrar: una cifra dicha, una lista o pasos, una cita, una función o idea clave. Si no hay nada, devuelve menos.
- NO inventes cifras ni textos que la persona no haya dicho. Idioma de los textos del gráfico: ${input.language}.
- "anchor": "top" (sobre la cabeza), "middle" o "bottom"; alterna y no pongas dos gráficos a la vez en la misma zona.

Responde SOLO JSON: { "overlays": [{ "startSec": number, "endSec": number, "type": string, "label": string, "anchor": "top" | "middle" | "bottom", "data": object }] }`
  try {
    const parsed = await chatJson<{ overlays?: unknown }>({ prompt, temperature: 0.4, timeoutMs: 30_000 })
    return sanitizePlannedOverlays(parsed.overlays, input.totalSec).slice(0, maxOverlays(input.totalSec))
  } catch (err) {
    if (isJobStoppedError(err)) throw err
    console.warn('planificador de overlays falló:', err instanceof Error ? err.message : err)
    return []
  }
}
