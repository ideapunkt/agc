import { z } from 'zod'
import { VIDEO_LOOK_CATALOG, videoLookKeySchema, type VideoLookKey } from './looks'

/**
 * Modelo de plantillas: separa tres ejes que hoy van mezclados en `kind` + `videoLook`.
 *  1. Plantilla (línea gráfica)
 *  2. Tipo de escena (layout de la escena)
 *  3. Fuente de media por escena
 * Este archivo solo define el contrato; todavía no lo consume el worker.
 */

export const VISUAL_MODES = ['motion', 'motion_stock', 'motion_ai', 'motion_stock_ai'] as const
export type VisualMode = (typeof VISUAL_MODES)[number]
export const visualModeSchema = z.enum(VISUAL_MODES)

/** Hoy todo video de stock se monta con Remotion + clips de stock. */
export const DEFAULT_VISUAL_MODE: VisualMode = 'motion_stock'

export type VisualModeInfo = {
  key: VisualMode
  label: string
  note: string
  usesStock: boolean
  usesAi: boolean
  /** 1 = el más barato. Sirve para ordenar y estimar costo relativo. */
  costRank: 1 | 2 | 3 | 4
}

export const VISUAL_MODE_CATALOG: VisualModeInfo[] = [
  {
    key: 'motion',
    label: '100 % Remotion',
    note: 'Todo generado por código: tipografía, formas, datos e imágenes propias. Sin stock ni IA.',
    usesStock: false,
    usesAi: false,
    costRank: 1,
  },
  {
    key: 'motion_stock',
    label: 'Remotion + stock',
    note: 'Gráficos animados sobre clips de stock.',
    usesStock: true,
    usesAi: false,
    costRank: 2,
  },
  {
    key: 'motion_ai',
    label: 'Remotion + IA',
    note: 'Gráficos animados por código con imágenes de IA de fondo en unas pocas escenas (tope de 4), sin stock.',
    usesStock: false,
    usesAi: true,
    costRank: 3,
  },
  {
    key: 'motion_stock_ai',
    label: 'Remotion + stock + IA',
    note: 'Stock, IA y gráficos combinados escena por escena, con tope de IA.',
    usesStock: true,
    usesAi: true,
    costRank: 4,
  },
]

export function findVisualMode(key?: string | null): VisualModeInfo {
  return (
    VISUAL_MODE_CATALOG.find((mode) => mode.key === key) ||
    VISUAL_MODE_CATALOG.find((mode) => mode.key === DEFAULT_VISUAL_MODE)!
  )
}

/**
 * Estimación orientativa de lo que consume un video según su modo: caracteres de voz (ElevenLabs cobra por
 * carácter; ~15 por segundo en español), minutos de render (en el banco local ~1,4× la duración, más ~5 s
 * por clip de stock descargado) y clips de stock (1 por escena y hasta 4 en las largas). No es un precio:
 * las tarifas dependen del plan de cada cuenta. Las imágenes de IA se cuentan como máximo (`MAX_AI_SCENES`), sin precio.
 */
export function estimateVisualMode(
  mode: VisualMode,
  durationSec: number,
  sceneCount: number,
): { voiceChars: number; renderMinutes: number; stockClips: [number, number] | null; aiImages: number } {
  const info = findVisualMode(mode)
  const stock = info.usesStock
  const clips: [number, number] | null = stock ? [sceneCount, sceneCount * 2] : null
  const downloadSec = clips ? clips[1] * 5 : 0
  return {
    voiceChars: Math.round(durationSec * 15),
    renderMinutes: Math.max(1, Math.round((durationSec * 1.4 + downloadSec) / 60)),
    stockClips: clips,
    aiImages: info.usesAi ? Math.min(MAX_AI_SCENES, sceneCount) : 0,
  }
}

/** Modos que el pipeline ya sabe producir. El resto del contrato está definido pero se rechaza al crear. */
export const IMPLEMENTED_VISUAL_MODES: readonly VisualMode[] = ['motion_stock', 'motion', 'motion_ai']

/** Tope de escenas con imagen de IA por video: cada imagen es una llamada de pago al modelo de imagen. */
export const MAX_AI_SCENES = 4

/** Modos sin metraje de stock: todo lo monta Remotion (con o sin imágenes de IA de fondo). */
export function isMotionVisualMode(mode?: string | null): boolean {
  return mode === 'motion' || mode === 'motion_ai'
}

export function isVisualModeImplemented(mode: VisualMode): boolean {
  return IMPLEMENTED_VISUAL_MODES.includes(mode)
}

/** Interpreta un valor suelto (formulario, payload) como modo visual; `undefined` si no es válido. */
export function parseVisualMode(raw?: unknown): VisualMode | undefined {
  const parsed = visualModeSchema.safeParse(String(raw ?? '').trim())
  return parsed.success ? parsed.data : undefined
}

/**
 * ¿Se monta con Remotion? Un proyecto con `visualMode` siempre; sin él, solo el
 * video de stock (comportamiento histórico), el resto sigue en ffmpeg.
 */
export function usesRemotionAssembly(opts: { kind?: string | null; visualMode?: string | null }): boolean {
  if (parseVisualMode(opts.visualMode)) return true
  return opts.kind === 'stock_video'
}

export const MEDIA_SOURCES = ['none', 'stock', 'ai', 'image'] as const
export type MediaSource = (typeof MEDIA_SOURCES)[number]
export const mediaSourceSchema = z.enum(MEDIA_SOURCES)

/** Fuentes de media que un modo permite. `none` e `image` (subida del usuario) siempre están. */
export function allowedMediaSources(mode: VisualMode): MediaSource[] {
  const info = findVisualMode(mode)
  return MEDIA_SOURCES.filter((source) => {
    if (source === 'stock') return info.usesStock
    if (source === 'ai') return info.usesAi
    return true
  })
}

export const SCENE_TYPES = [
  'footage',
  'title',
  'stat',
  'list',
  'quote',
  'compare',
  'chart',
  'split',
  'kinetic',
  'gallery',
  'timeline',
  'cta',
  'terminal',
  'badge',
  'progress',
  'highlight',
  'frame',
  'dialog',
] as const
export type SceneType = (typeof SCENE_TYPES)[number]
export const sceneTypeSchema = z.enum(SCENE_TYPES)

export type SceneTypeInfo = {
  key: SceneType
  label: string
  note: string
  /** `required`: sin media no tiene sentido; `optional`: puede llevar fondo; `none`: gráfico puro. */
  media: 'required' | 'optional' | 'none'
  /** Si ya existe el componente Remotion. El resto es catálogo planeado. */
  implemented: boolean
}

export const SCENE_TYPE_CATALOG: SceneTypeInfo[] = [
  { key: 'footage', label: 'Plano', note: 'Clip o imagen de fondo con rótulo y subtítulos (lo que hay hoy).', media: 'required', implemented: true },
  { key: 'title', label: 'Título', note: 'Pantalla de título o apertura de sección.', media: 'optional', implemented: true },
  { key: 'stat', label: 'Cifra', note: 'Número grande con contador animado y leyenda.', media: 'optional', implemented: true },
  { key: 'list', label: 'Lista', note: 'Puntos que entran uno a uno.', media: 'optional', implemented: true },
  { key: 'quote', label: 'Cita', note: 'Frase destacada con autor.', media: 'optional', implemented: true },
  { key: 'compare', label: 'Comparativa', note: 'Dos columnas lado a lado.', media: 'optional', implemented: true },
  { key: 'chart', label: 'Gráfica', note: 'Barras, líneas o porcentaje dibujados por código.', media: 'none', implemented: true },
  { key: 'split', label: 'Pantalla dividida', note: 'Imagen propia a un lado, texto al otro.', media: 'required', implemented: true },
  { key: 'kinetic', label: 'Texto cinético', note: 'Frase clave palabra por palabra.', media: 'optional', implemented: true },
  { key: 'gallery', label: 'Galería', note: 'Varias imágenes propias en cuadrícula.', media: 'required', implemented: true },
  { key: 'timeline', label: 'Línea de tiempo', note: 'Hitos conectados que se dibujan.', media: 'none', implemented: true },
  { key: 'terminal', label: 'Terminal / código', note: 'Ventana de terminal con líneas que se escriben.', media: 'none', implemented: true },
  { key: 'badge', label: 'Tarjeta con icono', note: 'Icono de app con rótulo de capítulo y título.', media: 'none', implemented: true },
  { key: 'progress', label: 'Progreso', note: 'Anillo o barra de porcentaje que se llena.', media: 'none', implemented: true },
  { key: 'highlight', label: 'Texto resaltado', note: 'Tarjeta de texto con frases subrayadas con marcador.', media: 'none', implemented: true },
  { key: 'frame', label: 'Marco', note: 'Frase dentro de un marco que se dibuja alrededor del texto.', media: 'none', implemented: true },
  { key: 'dialog', label: 'Diálogo con opciones', note: 'Pregunta con opciones; una se marca como elegida.', media: 'none', implemented: true },
  { key: 'cta', label: 'Cierre / CTA', note: 'Llamado a la acción con contacto.', media: 'optional', implemented: true },
]

export function findSceneType(key?: string | null): SceneTypeInfo {
  return SCENE_TYPE_CATALOG.find((row) => row.key === key) || SCENE_TYPE_CATALOG[0]!
}

export const sceneMediaSchema = z.object({
  source: mediaSourceSchema.default('none'),
  /** Búsqueda en stock (source = stock). */
  query: z.string().trim().max(200).optional(),
  /** Prompt de imagen/clip (source = ai). */
  prompt: z.string().trim().max(2000).optional(),
  /** Archivo propio ya subido (source = image). */
  src: z.string().trim().max(500).optional(),
})
export type SceneMedia = z.infer<typeof sceneMediaSchema>

/**
 * Escena del video: qué se dice, cómo se ve (tipo) y de dónde sale el fondo (media).
 * `data` lleva los campos propios de cada tipo (cifra, ítems, cita…) y se valida
 * por tipo cuando cada componente esté implementado.
 */
export const sceneSpecSchema = z.object({
  type: sceneTypeSchema.default('footage'),
  narration: z.string().trim().max(2000).default(''),
  label: z.string().trim().max(80).optional(),
  media: sceneMediaSchema.default({ source: 'none' }),
  data: z.record(z.string(), z.unknown()).optional(),
})
export type SceneSpec = z.infer<typeof sceneSpecSchema>

/** Escena válida solo si su fuente de media está permitida por el modo y el tipo. */
export function validateSceneForMode(scene: SceneSpec, mode: VisualMode): string | null {
  if (!allowedMediaSources(mode).includes(scene.media.source)) {
    return `La fuente "${scene.media.source}" no está permitida en el modo ${mode}`
  }
  const info = findSceneType(scene.type)
  if (info.media === 'required' && scene.media.source === 'none') {
    return `La escena "${info.key}" necesita media`
  }
  return null
}

export type Template = {
  key: string
  label: string
  note: string
  /** Look base (grade, ritmo, transición) del que parte la plantilla. */
  baseLook: VideoLookKey
  /** Modos de generación que la plantilla soporta. */
  visualModes: VisualMode[]
  /** Tipos de escena que la plantilla sabe dibujar. */
  sceneTypes: SceneType[]
}

/**
 * Las 5 plantillas iniciales son los looks existentes: mantienen compatibilidad
 * con los proyectos actuales mientras se construye el catálogo grande.
 */
export const TEMPLATE_CATALOG: Template[] = VIDEO_LOOK_CATALOG.map((look) => ({
  key: look.key,
  label: look.label,
  note: look.note,
  baseLook: look.key,
  visualModes: ['motion_stock'],
  sceneTypes: ['footage'],
}))

export const DEFAULT_TEMPLATE_KEY = 'news'

export function findTemplate(key?: string | null): Template {
  return (
    TEMPLATE_CATALOG.find((row) => row.key === key) ||
    TEMPLATE_CATALOG.find((row) => row.key === DEFAULT_TEMPLATE_KEY)!
  )
}

export const templateKeySchema = videoLookKeySchema
