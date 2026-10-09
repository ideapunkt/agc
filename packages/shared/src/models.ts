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
    key: 'bytedance/seedance-2.0-fast',
    label: 'Seedance 2.0 Fast',
    note: 'Anima personajes · 10 s · default',
  },
  {
    key: 'bytedance/seedance-2.0',
    label: 'Seedance 2.0',
    note: 'Más detalle · 10 s',
  },
  {
    key: 'bytedance/seedance-1-5-pro',
    label: 'Seedance 1.5 Pro',
    note: 'Image→video · 10 s',
  },
  {
    key: 'google/veo-3.1',
    label: 'Veo 3.1',
    note: 'Google · máx 8 s',
  },
  {
    key: 'google/veo-3.1-fast',
    label: 'Veo 3.1 Fast',
    note: 'Más rápido · máx 8 s',
  },
  {
    key: 'openai/sora-2',
    label: 'Sora 2',
    note: 'OpenAI · hasta 12 s',
  },
  {
    key: 'openai/sora-2-pro',
    label: 'Sora 2 Pro',
    note: 'OpenAI · top · hasta 12 s',
  },
  {
    key: 'ken_burns',
    label: 'Solo paneo (sin IA)',
    note: 'No anima personajes · 10 s',
  },
]

export const DEFAULT_IMAGE_MODEL_KEY = IMAGE_MODEL_CATALOG[0]!.key
export const DEFAULT_VIDEO_MODEL_KEY = 'bytedance/seedance-2.0-fast'
/** Lip-sync de una foto con un audio nuestro. No entra al catálogo de clips. */
export const AVATAR_VIDEO_MODEL = 'heygen/avatar-iv'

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

/** Otro proveedor con el mismo fotograma si el elegido rechaza la still. */
export function fallbackVideoModel(failedKey?: string | null) {
  const k = (failedKey || '').trim()
  if (k.startsWith('bytedance/')) return 'google/veo-3.1-fast'
  if (k === 'google/veo-3.1') return 'google/veo-3.1-fast'
  if (k === 'google/veo-3.1-fast') return 'google/veo-3.1'
  return null
}

export function videoModelShortLabel(key?: string | null) {
  const k = (key || '').trim()
  if (k.startsWith('google/veo')) return 'veo'
  if (k.startsWith('bytedance/seedance')) return 'seedance'
  if (k.startsWith('openai/sora')) return 'sora'
  if (k.startsWith('heygen/')) return 'avatar'
  if (k === 'ken_burns') return 'paneo'
  if (!k) return 'video ia'
  return k.split('/')[1] || k
}

export function resolveAiVideoModel(opts: {
  motion?: 'animate' | 'ken_burns' | 'presenter' | null
  video_model?: string | null
}) {
  if (opts.motion === 'presenter') return AVATAR_VIDEO_MODEL
  if (opts.motion === 'ken_burns') return 'ken_burns'
  if (opts.motion === 'animate') {
    const key = (opts.video_model || DEFAULT_VIDEO_MODEL_KEY).trim()
    return isKenBurnsVideoModel(key) ? DEFAULT_VIDEO_MODEL_KEY : findVideoModel(key).key
  }
  return findVideoModel(opts.video_model || DEFAULT_VIDEO_MODEL_KEY).key
}

export function sceneWantsMotion(
  scene: { motionMode?: string | null },
  videoModel?: string | null,
) {
  if (scene.motionMode === 'ken_burns') return false
  if (scene.motionMode === 'animate') return true
  return !isKenBurnsVideoModel(videoModel)
}
