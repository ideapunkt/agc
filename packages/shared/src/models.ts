export type OpenRouterModelOption = {
  /** Valor que se manda a OpenRouter (o clave especial ken_burns). */
  key: string
  label: string
  note: string
}

/** Modelos de imagen vía OpenRouter (chat modalities o /images). */
export const IMAGE_MODEL_CATALOG: OpenRouterModelOption[] = [
  {
    key: 'google/gemini-2.5-flash-image',
    label: 'Gemini 2.5 Flash Image',
    note: 'Rápido · buen default',
  },
  {
    key: 'google/gemini-3-pro-image-preview',
    label: 'Gemini 3 Pro Image',
    note: 'Más detalle · más caro',
  },
  {
    key: 'black-forest-labs/flux.2-pro',
    label: 'FLUX.2 Pro',
    note: 'Fotorealismo',
  },
  {
    key: 'black-forest-labs/flux.2-flex',
    label: 'FLUX.2 Flex',
    note: 'Equilibrio calidad/costo',
  },
  {
    key: 'openai/gpt-5-image-mini',
    label: 'GPT-5 Image Mini',
    note: 'OpenAI · liviano',
  },
]

/**
 * Modelos de video vía OpenRouter `/api/v1/videos`.
 * `ken_burns` = no llama al API de video; anima la imagen en Remotion.
 */
export const VIDEO_MODEL_CATALOG: OpenRouterModelOption[] = [
  {
    key: 'bytedance/seedance-1-5-pro',
    label: 'Seedance 1.5 Pro',
    note: 'Anima la still aprobada',
  },
  {
    key: 'ken_burns',
    label: 'Ken Burns (sin video IA)',
    note: 'Barato · paneo sobre la imagen',
  },
  {
    key: 'google/veo-3.1',
    label: 'Veo 3.1',
    note: 'Google · image→video',
  },
  {
    key: 'google/veo-3.1-fast',
    label: 'Veo 3.1 Fast',
    note: 'Más rápido',
  },
  {
    key: 'openai/sora-2',
    label: 'Sora 2',
    note: 'OpenAI',
  },
  {
    key: 'openai/sora-2-pro',
    label: 'Sora 2 Pro',
    note: 'OpenAI · top',
  },
]

export const DEFAULT_IMAGE_MODEL_KEY = IMAGE_MODEL_CATALOG[0]!.key
export const DEFAULT_VIDEO_MODEL_KEY = 'bytedance/seedance-1-5-pro'

export function findImageModel(key?: string | null) {
  if (!key) return IMAGE_MODEL_CATALOG.find((m) => m.key === DEFAULT_IMAGE_MODEL_KEY)!
  return IMAGE_MODEL_CATALOG.find((m) => m.key === key) || IMAGE_MODEL_CATALOG[0]!
}

export function findVideoModel(key?: string | null) {
  if (!key) return VIDEO_MODEL_CATALOG.find((m) => m.key === DEFAULT_VIDEO_MODEL_KEY)!
  return VIDEO_MODEL_CATALOG.find((m) => m.key === key) || VIDEO_MODEL_CATALOG[0]!
}

export function isKenBurnsVideoModel(key?: string | null) {
  const k = (key || DEFAULT_VIDEO_MODEL_KEY).trim()
  return !k || k === 'ken_burns' || k === 'none'
}
