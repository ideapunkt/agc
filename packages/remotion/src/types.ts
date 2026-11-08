export type CaptionWord = { text: string; startFrame: number; endFrame: number }
export type CaptionCue = { text: string; startFrame: number; endFrame: number; words?: CaptionWord[] }

export type VideoLookProps = {
  key?: string
  transition?: 'cut' | 'dissolve' | 'dip' | 'slide' | 'wipe' | 'zoom' | 'flip' | 'clock' | 'iris' | 'blinds' | 'halftone'
  /** Transiciones de entrada que se alternan escena a escena (solo si la base se solapa). */
  transitionPool?: ('dissolve' | 'slide' | 'wipe' | 'zoom' | 'flip' | 'clock' | 'iris' | 'blinds' | 'halftone')[]
  transitionSec?: number
  kenBurns?: 'off' | 'subtle' | 'medium'
  motion?: 'standard' | 'crisp' | 'smooth' | 'lively'
  ducking?: number
  letterbox?: boolean
  vignette?: number
  /** Intensidad del grano de película (0 a 1); sin valor, sin grano. */
  grain?: number
  /** La viñeta respira lentamente en vez de quedar fija. */
  vignettePulse?: boolean
  scrim?: 'none' | 'soft' | 'heavy'
  grade?: { contrast?: number; saturate?: number; brightness?: number; temperature?: number }
  titleStyle?: 'lower-third' | 'headline' | 'whisper' | 'none'
  sceneTitles?: boolean
  contactStrip?: boolean
  musicCredit?: boolean
  logoOpacity?: number
  accent?: string
  surface?: {
    tone: 'dark' | 'light'
    bg: string
    ink: string
    style: 'glow' | 'grid' | 'flat'
    accent2?: string
    display?: 'sans' | 'condensed' | 'serif' | 'geometric' | 'elegant' | 'mono' | 'grotesk'
    radius?: number
    card?: 'tint' | 'solid' | 'outline'
    motif?: 'none' | 'rings' | 'circles' | 'rule' | 'diagonal' | 'frame' | 'dots'
  }
}

/** Tipos de escena que Remotion sabe dibujar. `footage` es el plano de siempre (fondo + subtítulos). */
export type MotionSceneType =
  | 'footage'
  | 'title'
  | 'stat'
  | 'list'
  | 'quote'
  | 'cta'
  | 'compare'
  | 'chart'
  | 'timeline'
  | 'kinetic'
  | 'terminal'
  | 'badge'
  | 'progress'
  | 'highlight'
  | 'frame'
  | 'dialog'
  | 'split'
  | 'gallery'
  /** Ficha animada de una propiedad (solo real estate). */
  | 'property_specs'
  /** Mapa de la zona con puntos de interés (solo real estate). */
  | 'area_map'

export type SceneProps = {
  /** Por defecto `footage`. El resto son escenas gráficas dibujadas por código. */
  type?: MotionSceneType
  /** Datos propios del tipo: cifra, ítems, cita… */
  data?: Record<string, unknown>
  /** Etiqueta corta sobre el contenido (sección, kicker). */
  label?: string
  videoSrc?: string
  videoSrcB?: string
  /** Planos tercero y cuarto de una escena larga (tras `videoSrcB`). */
  videoSrcExtra?: string[]
  imageSrc?: string
  audioSrc: string
  durationInFrames: number
  onScreenTitle?: string
  captions: CaptionCue[]
  /** Fotogramas (relativos a la escena) donde cae un pulso de la música; los cortes se pegan a ellos. */
  beatFrames?: number[]
}

export type NewsVideoProps = {
  title: string
  sourceDomain: string
  orientation: 'horizontal' | 'vertical'
  brandName?: string
  logoSrc?: string
  contactUrl?: string
  contactPhone?: string
  bumper?: 'none' | 'in_out' | 'out' | string
  bumperLook?: { bgColor?: string; logoSizePct?: number; contactSizePct?: number }
  videoLook?: VideoLookProps
  showCaptions?: boolean
  captionLook?: { font?: 'look' | 'sans' | 'serif' | 'mono'; sizePct?: number; placement?: 'bottom' | 'center' | 'top'; highlight?: boolean }
  musicSrc?: string
  musicVolume?: number
  musicCredit?: string
  musicLicense?: string
  scenes: SceneProps[]
}


/** Momento gráfico sobre un video base (ver `OverlaySpec` en shared): fotogramas y zona fija. */
export type OverlayProps = {
  startFrame: number
  endFrame: number
  type: MotionSceneType
  label?: string
  data?: Record<string, unknown>
  anchor?: 'top' | 'middle' | 'bottom'
}

/** Video base con overlays gráficos encima. Sin `videoSrc` se usa `imageSrc` (útil para pruebas). */
export type OverlayVideoProps = {
  orientation: 'horizontal' | 'vertical'
  videoSrc?: string
  imageSrc?: string
  durationInFrames: number
  overlays: OverlayProps[]
  /** Modos de composición en el tiempo (`full`, `window`, `graphic`); sin ellos, todo en `full`. */
  segments?: { startFrame: number; endFrame: number; mode: 'full' | 'window' | 'graphic'; background?: 'light' | 'dark' }[]
  videoLook?: VideoLookProps
  /** Subtítulos con fotogramas absolutos del video (y palabras para resaltar la activa). */
  captions?: CaptionCue[]
  captionLook?: NewsVideoProps['captionLook']
}
