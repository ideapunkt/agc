import { z } from 'zod'
import { normalizeOverlays, overlaySpecSchema } from './overlays'

/**
 * Video de una persona hablando a cámara (9.6): el usuario sube su grabación, se transcribe, el
 * planificador propone gráficos y cambios de modo, y todo se revisa antes de renderizar.
 */
export const COMPOSITION_MODES = ['full', 'window', 'graphic'] as const
export type CompositionModeKey = (typeof COMPOSITION_MODES)[number]

export const MIN_SEGMENT_SEC = 1

/** Tramo del video con un modo de composición (`full`, `window` o `graphic`), en segundos. */
export const segmentSpecSchema = z.object({
  startSec: z.number().min(0),
  endSec: z.number().min(0),
  mode: z.enum(COMPOSITION_MODES),
  background: z.enum(['light', 'dark']).default('light'),
})
export type SegmentSpec = z.infer<typeof segmentSpecSchema>

/**
 * Limpia los tramos de cualquier origen (formulario, API): descarta lo inválido, recorta al largo del
 * video, exige una duración mínima y no deja solapes (el que empieza después espera a que acabe el anterior).
 * Los huecos entre tramos se quedan en `full`, el modo por defecto.
 */
export function normalizeSegmentSpecs(raw: unknown, totalSec: number): SegmentSpec[] {
  if (!Array.isArray(raw) || !(totalSec > 0)) return []
  const parsed: SegmentSpec[] = []
  for (const row of raw) {
    const result = segmentSpecSchema.safeParse(row)
    if (!result.success) continue
    parsed.push({ ...result.data, startSec: Math.min(result.data.startSec, totalSec), endSec: Math.min(result.data.endSec, totalSec) })
  }
  parsed.sort((a, b) => a.startSec - b.startSec)
  const out: SegmentSpec[] = []
  let lastEnd = 0
  for (const seg of parsed) {
    const startSec = Math.max(seg.startSec, lastEnd)
    if (seg.endSec - startSec < MIN_SEGMENT_SEC) continue
    out.push({ ...seg, startSec })
    lastEnd = seg.endSec
  }
  return out
}

/** Tramos en fotogramas, tal como los pide `OverlayVideo`. */
export function segmentsToFrames(segments: SegmentSpec[], fps: number) {
  return segments.map((s) => ({
    startFrame: Math.round(s.startSec * fps),
    endFrame: Math.max(Math.round(s.startSec * fps) + 1, Math.round(s.endSec * fps)),
    mode: s.mode,
    background: s.background,
  }))
}

export const transcriptWordSchema = z.object({
  text: z.string().max(80),
  startSec: z.number().min(0),
  endSec: z.number().min(0),
})

/** Borrador de una grabación: lo que se revisa en la línea de tiempo antes de renderizar. */
export const recordingDraftSchema = z.object({
  title: z.string().max(300).default(''),
  language: z.string().max(8).default('es'),
  durationSec: z.number().positive(),
  uploadId: z.string().default(''),
  words: z.array(transcriptWordSchema).max(20000).default([]),
  overlays: z.array(overlaySpecSchema).max(60).default([]),
  segments: z.array(segmentSpecSchema).max(60).default([]),
})
export type RecordingDraft = z.infer<typeof recordingDraftSchema>

/** Aplica la limpieza de overlays y tramos al largo real del video. */
export function cleanRecordingDraft(draft: RecordingDraft): RecordingDraft {
  return {
    ...draft,
    overlays: normalizeOverlays(draft.overlays, draft.durationSec),
    segments: normalizeSegmentSpecs(draft.segments, draft.durationSec),
  }
}

export const createRecordingInput = z.object({
  upload_id: z.string().min(10),
  title: z.string().max(200).optional(),
  language: z.string().max(8).optional(),
  orientation: z.enum(['horizontal', 'vertical']).default('vertical'),
  video_look: z.string().max(40).optional(),
  caption_look: z.unknown().optional(),
})
export type CreateRecordingInput = z.infer<typeof createRecordingInput>

/** Gráficos grandes: ocupan media pantalla, así que la persona pasa a la ventana de abajo y ellos van arriba. */
const WINDOW_TYPES = new Set(['list', 'chart', 'compare', 'timeline', 'terminal', 'highlight', 'dialog'])
/** Gráficos que son el contenido (una frase, un título): la persona se oculta y se oye su voz. */
const GRAPHIC_TYPES = new Set(['kinetic', 'quote', 'frame', 'title'])
const SEGMENT_PAD_SEC = 0.2
/** Un tramo graphic no debería durar menos para no parecer un parpadeo. */
const MIN_GRAPHIC_SEC = 2
/** Dos tramos del mismo modo a menos de esto se unen en uno; si son de modo distinto, el segundo empieza cuando acaba el primero. */
const MIN_BREATH_SEC = 1.5

/**
 * Propone los cambios de modo a partir de los gráficos ya planificados: ventana (y gráfico arriba) para los
 * grandes, solo gráfico para frases y títulos, y pantalla completa para el resto. Es una propuesta: el usuario
 * la edita en la revisión. Devuelve también los overlays con la zona ajustada (en `window` van arriba).
 */
export function proposeSegments(
  overlays: z.infer<typeof overlaySpecSchema>[],
  totalSec: number,
  tone: 'light' | 'dark' = 'light',
): { segments: SegmentSpec[]; overlays: z.infer<typeof overlaySpecSchema>[] } {
  const background = tone === 'dark' ? 'dark' : 'light'
  const raw: SegmentSpec[] = []
  const adjusted = overlays.map((overlay) => {
    const duration = overlay.endSec - overlay.startSec
    const startSec = Math.max(0, overlay.startSec - SEGMENT_PAD_SEC)
    const endSec = Math.min(totalSec, overlay.endSec + SEGMENT_PAD_SEC)
    if (WINDOW_TYPES.has(overlay.type)) {
      raw.push({ startSec, endSec, mode: 'window', background })
      return { ...overlay, anchor: 'top' as const }
    }
    if (GRAPHIC_TYPES.has(overlay.type) && duration >= MIN_GRAPHIC_SEC) {
      raw.push({ startSec, endSec, mode: 'graphic', background })
      return { ...overlay, anchor: 'middle' as const }
    }
    return overlay
  })
  raw.sort((a, b) => a.startSec - b.startSec)
  // Une tramos del mismo modo casi pegados y evita que dos modos distintos se solapen.
  const merged: SegmentSpec[] = []
  for (const seg of raw) {
    const prev = merged[merged.length - 1]
    if (prev && seg.startSec - prev.endSec < MIN_BREATH_SEC) {
      if (prev.mode === seg.mode) {
        prev.endSec = Math.max(prev.endSec, seg.endSec)
        continue
      }
      seg.startSec = Math.max(seg.startSec, prev.endSec)
    }
    merged.push({ ...seg })
  }
  return { segments: normalizeSegmentSpecs(merged, totalSec), overlays: adjusted }
}
