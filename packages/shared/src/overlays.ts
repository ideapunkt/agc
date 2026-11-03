import { z } from 'zod'
import { SCENE_TYPES, type SceneType } from './templates'

/** Zonas fijas donde cae un overlay (el seguimiento de cabeza llegará después, 9.3). */
export const OVERLAY_ANCHORS = ['top', 'middle', 'bottom'] as const
export type OverlayAnchor = (typeof OVERLAY_ANCHORS)[number]

/** Tipos de escena que pueden ir como overlay: los gráficos sin foto obligatoria ni imágenes propias. */
export const OVERLAY_TYPES = SCENE_TYPES.filter(
  (type) => !['footage', 'split', 'gallery', 'cta'].includes(type),
) as SceneType[]

export const MAX_OVERLAYS = 40
export const MIN_OVERLAY_SEC = 0.8

/**
 * Momento gráfico que se dibuja sobre un video base: de `startSec` a `endSec`, con los datos de un tipo
 * de escena (`stat`, `list`, `terminal`…) en una zona fija. Mismo `data` que el de las escenas.
 */
export const overlaySpecSchema = z.object({
  startSec: z.number().min(0),
  endSec: z.number().min(0),
  type: z.enum(SCENE_TYPES as unknown as [SceneType, ...SceneType[]]),
  label: z.string().max(40).optional(),
  data: z.record(z.unknown()).default({}),
  anchor: z.enum(OVERLAY_ANCHORS).default('middle'),
})
export type OverlaySpec = z.infer<typeof overlaySpecSchema>

/**
 * Limpia una lista de overlays de cualquier origen (LLM, formulario, API): descarta lo inválido o de un
 * tipo que no admite overlay, recorta al largo del video, exige una duración mínima y no deja que
 * dos overlays ocupen la misma zona a la vez (el que empieza después espera a que acabe el anterior).
 */
export function normalizeOverlays(raw: unknown, totalSec: number): OverlaySpec[] {
  if (!Array.isArray(raw) || !(totalSec > 0)) return []
  const parsed: OverlaySpec[] = []
  for (const row of raw) {
    const result = overlaySpecSchema.safeParse(row)
    if (!result.success || !OVERLAY_TYPES.includes(result.data.type)) continue
    const startSec = Math.min(result.data.startSec, totalSec)
    const endSec = Math.min(result.data.endSec, totalSec)
    parsed.push({ ...result.data, startSec, endSec })
  }
  parsed.sort((a, b) => a.startSec - b.startSec)
  const lastEnd = new Map<OverlayAnchor, number>()
  const out: OverlaySpec[] = []
  for (const overlay of parsed) {
    const startSec = Math.max(overlay.startSec, lastEnd.get(overlay.anchor) ?? 0)
    if (overlay.endSec - startSec < MIN_OVERLAY_SEC) continue
    lastEnd.set(overlay.anchor, overlay.endSec)
    out.push({ ...overlay, startSec })
    if (out.length >= MAX_OVERLAYS) break
  }
  return out
}

/** Overlays en fotogramas, tal como los pide Remotion. */
export function overlaysToFrames(overlays: OverlaySpec[], fps: number) {
  return overlays.map((o) => ({
    startFrame: Math.round(o.startSec * fps),
    endFrame: Math.max(Math.round(o.startSec * fps) + 1, Math.round(o.endSec * fps)),
    type: o.type,
    label: o.label || '',
    data: o.data,
    anchor: o.anchor,
  }))
}
