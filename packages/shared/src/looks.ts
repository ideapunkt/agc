import { z } from 'zod'

export const VIDEO_LOOK_KEYS = ['news', 'social', 'cinematic', 'corporate', 'minimal', 'peach', 'editorial', 'neon', 'paper', 'brutal', 'pastel', 'sunset'] as const
export type VideoLookKey = (typeof VIDEO_LOOK_KEYS)[number]

export const videoLookKeySchema = z.enum(VIDEO_LOOK_KEYS)
export const DEFAULT_VIDEO_LOOK_KEY: VideoLookKey = 'news'

export type VideoLookTransition = 'cut' | 'dissolve' | 'dip' | 'slide' | 'wipe' | 'zoom' | 'flip' | 'clock' | 'iris' | 'blinds' | 'halftone'
export type VideoLookKenBurns = 'off' | 'subtle' | 'medium'
export type VideoLookScrim = 'none' | 'soft' | 'heavy'
export type VideoLookTitleStyle = 'lower-third' | 'headline' | 'whisper' | 'none'

export type VideoLookGrade = {
  contrast: number
  saturate: number
  brightness: number
  /** -1 frío … +1 cálido */
  temperature: number
}

/** Fondo y tinta de las escenas gráficas (sin metraje): cada look tiene el suyo. */
export type VideoLookSurface = {
  tone: 'dark' | 'light'
  bg: string
  ink: string
  style: 'glow' | 'grid' | 'flat'
  /** Segundo color de la paleta (bloques alternos, líneas). Por defecto, el acento. */
  accent2?: string
  /**
   * Tipografía de las escenas gráficas: `sans` (sistema), `condensed` (titulares altos en mayúsculas),
   * `serif` (editorial), `geometric` (redondeada y pesada), `elegant` (serif fina en mayúsculas),
   * `mono` y `grotesk`.
   */
  display?: 'sans' | 'condensed' | 'serif' | 'geometric' | 'elegant' | 'mono' | 'grotesk'
  /** Esquinas de las tarjetas, en px. */
  radius?: number
  /** `tint` translúcida, `solid` bloques de color, `outline` solo borde. */
  card?: 'tint' | 'solid' | 'outline'
  /**
   * Dibujo decorativo del fondo. Por defecto `rings` en glow/grid y `none` en flat.
   * `rule` filetes de periódico, `diagonal` bandas inclinadas, `frame` esquinas de visor, `dots` retícula de puntos.
   */
  motif?: 'none' | 'rings' | 'circles' | 'rule' | 'diagonal' | 'frame' | 'dots'
}

export type VideoLook = {
  key: VideoLookKey
  label: string
  note: string
  clipSec: number
  transition: VideoLookTransition
  /** Transiciones de entrada que se alternan escena a escena (solo si la base se solapa). */
  transitionPool?: VideoLookTransition[]
  transitionSec: number
  broll: boolean
  kenBurns: VideoLookKenBurns
  /** Carácter de los resortes de entrada: `crisp` seco, `smooth` suave, `lively` con rebote; sin valor, el estándar. */
  motion?: 'standard' | 'crisp' | 'smooth' | 'lively'
  ducking: number
  letterbox: boolean
  vignette: number
  /** Grano de película (0 a 1) y viñeta que respira; opcionales, sin valor no hay grano ni pulso. */
  grain?: number
  vignettePulse?: boolean
  scrim: VideoLookScrim
  grade: VideoLookGrade
  titleStyle: VideoLookTitleStyle
  sceneTitles: boolean
  contactStrip: boolean
  musicCredit: boolean
  logoOpacity: number
  accent: string
  surface: VideoLookSurface
  scriptTitleHint: string
  scriptLabelHint: string
  scriptVisualHint: string
}

export const VIDEO_LOOK_CATALOG: VideoLook[] = [
  {
    key: 'news',
    label: 'News',
    note: 'Lower third, titular y wipes rápidos. Ritmo de noticiero.',
    clipSec: 7,
    transition: 'wipe',
    transitionSec: 0.22,
    broll: true,
    kenBurns: 'subtle',
    motion: 'crisp',
    grain: 0.05,
    ducking: 0.38,
    letterbox: false,
    vignette: 0.28,
    scrim: 'soft',
    grade: { contrast: 1.08, saturate: 0.92, brightness: 0.98, temperature: 0.06 },
    titleStyle: 'lower-third',
    sceneTitles: true,
    contactStrip: false,
    musicCredit: true,
    logoOpacity: 0.92,
    accent: '#c45c26',
    surface: { tone: 'dark', bg: '#0d0d10', ink: '#f4f0e8', style: 'glow', display: 'serif', radius: 6, card: 'outline', motif: 'rule' },
    scriptTitleHint: 'titular noticioso, concreto, máximo 8 palabras',
    scriptLabelHint: 'etiqueta de sección, máximo 5 palabras, tono informativo',
    scriptVisualHint: 'acción real, gente y lugares, como cobertura de calle',
  },
  {
    key: 'social',
    label: 'Social',
    note: 'Ganchos grandes, zoom corto y slides rápidos para redes.',
    clipSec: 5,
    transition: 'slide',
    transitionSec: 0.3,
    broll: true,
    kenBurns: 'medium',
    motion: 'lively',
    ducking: 0.32,
    letterbox: false,
    vignette: 0.22,
    scrim: 'heavy',
    grade: { contrast: 1.12, saturate: 1.08, brightness: 1.02, temperature: 0.12 },
    titleStyle: 'headline',
    sceneTitles: true,
    contactStrip: false,
    musicCredit: true,
    logoOpacity: 0.88,
    accent: '#f0c14b',
    surface: { tone: 'dark', bg: '#0a0a14', ink: '#ffffff', style: 'glow', display: 'geometric', radius: 30, card: 'tint', motif: 'diagonal' },
    scriptTitleHint: 'gancho corto para redes, máximo 6 palabras',
    scriptLabelHint: 'frase punchy, máximo 4 palabras',
    scriptVisualHint: 'planos cercanos, manos, caras, movimiento claro',
  },
  {
    key: 'cinematic',
    label: 'Cinematic',
    note: 'Letterbox, dissolve lento, grade y tomas más largas.',
    clipSec: 9,
    transition: 'dissolve',
    transitionSec: 0.5,
    broll: true,
    kenBurns: 'subtle',
    motion: 'smooth',
    grain: 0.14,
    vignettePulse: true,
    ducking: 0.42,
    letterbox: true,
    vignette: 0.45,
    scrim: 'soft',
    grade: { contrast: 1.1, saturate: 0.82, brightness: 0.94, temperature: -0.14 },
    titleStyle: 'whisper',
    sceneTitles: true,
    contactStrip: false,
    musicCredit: true,
    logoOpacity: 0.7,
    accent: '#d4c4a8',
    surface: { tone: 'dark', bg: '#0b0908', ink: '#efe6d6', style: 'flat', display: 'elegant', radius: 2, card: 'outline', motif: 'frame' },
    scriptTitleHint: 'título atmosférico, no de aviso, máximo 7 palabras',
    scriptLabelHint: 'rótulo discreto, máximo 5 palabras',
    scriptVisualHint: 'paisaje, luz, textura, movimiento de cámara implícito',
  },
  {
    key: 'corporate',
    label: 'Corporate',
    note: 'Dip a marca, contacto visible y tipografía limpia.',
    clipSec: 7,
    transition: 'dip',
    transitionSec: 0.4,
    broll: false,
    kenBurns: 'off',
    motion: 'smooth',
    ducking: 0.36,
    letterbox: false,
    vignette: 0.18,
    scrim: 'soft',
    grade: { contrast: 1.04, saturate: 0.9, brightness: 1, temperature: 0 },
    titleStyle: 'lower-third',
    sceneTitles: true,
    contactStrip: true,
    musicCredit: true,
    logoOpacity: 0.95,
    accent: '#2a4a6e',
    surface: { tone: 'light', bg: '#f3f5f8', ink: '#14202e', style: 'grid', display: 'grotesk', radius: 14, card: 'tint', motif: 'dots' },
    scriptTitleHint: 'beneficio o servicio, tono formal, máximo 8 palabras',
    scriptLabelHint: 'rótulo de sección corporativo, máximo 5 palabras',
    scriptVisualHint: 'oficinas, equipos, producto, handshake, espacio real',
  },
  {
    key: 'minimal',
    label: 'Minimal',
    note: 'Casi sin gráficos: grade suave, ducking y cortes secos.',
    clipSec: 10,
    transition: 'cut',
    transitionSec: 0,
    broll: false,
    kenBurns: 'off',
    motion: 'crisp',
    ducking: 0.5,
    letterbox: false,
    vignette: 0.12,
    scrim: 'soft',
    grade: { contrast: 1.04, saturate: 0.96, brightness: 1, temperature: 0 },
    titleStyle: 'none',
    sceneTitles: false,
    contactStrip: false,
    musicCredit: true,
    logoOpacity: 0.85,
    accent: '#8a8478',
    surface: { tone: 'light', bg: '#f1efea', ink: '#1b1a18', style: 'flat', display: 'mono', radius: 10, card: 'tint', motif: 'none' },
    scriptTitleHint: 'titular neutro, máximo 8 palabras',
    scriptLabelHint: 'etiqueta corta, máximo 5 palabras',
    scriptVisualHint: 'planos claros y estables, sin efectos',
  },
  {
    key: 'peach',
    label: 'Durazno y acero',
    note: 'Fondo arena, bloques durazno y azul acero, tipografía condensada en mayúsculas. Pensado para video 100 % Remotion.',
    clipSec: 10,
    transition: 'slide',
    transitionPool: ['slide', 'iris', 'flip', 'halftone'],
    transitionSec: 0.3,
    broll: false,
    kenBurns: 'subtle',
    ducking: 0.4,
    letterbox: false,
    vignette: 0,
    scrim: 'soft',
    grade: { contrast: 1.02, saturate: 1, brightness: 1, temperature: 0.04 },
    titleStyle: 'none',
    sceneTitles: false,
    contactStrip: false,
    musicCredit: true,
    logoOpacity: 0.9,
    accent: '#fe8254',
    surface: { tone: 'light', bg: '#e8dfc8', ink: '#3f5a62', style: 'flat', accent2: '#3f5a62', display: 'condensed', radius: 26, card: 'solid' },
    scriptTitleHint: 'titular corto y rotundo, máximo 6 palabras',
    scriptLabelHint: 'etiqueta corta, máximo 3 palabras',
    scriptVisualHint: 'planos limpios con colores cálidos',
  },
  {
    key: 'editorial',
    label: 'Editorial rojo',
    note: 'Fondo marfil, círculos rojos y línea verde azulada, estilo infografía editorial. Pensado para video 100 % Remotion.',
    clipSec: 10,
    transition: 'wipe',
    transitionPool: ['wipe', 'clock', 'iris', 'blinds'],
    transitionSec: 0.25,
    broll: false,
    kenBurns: 'subtle',
    ducking: 0.4,
    letterbox: false,
    vignette: 0,
    scrim: 'soft',
    grade: { contrast: 1.04, saturate: 1, brightness: 1, temperature: 0 },
    titleStyle: 'none',
    sceneTitles: false,
    contactStrip: false,
    musicCredit: true,
    logoOpacity: 0.9,
    accent: '#e02b14',
    surface: { tone: 'light', bg: '#f0efe8', ink: '#1a1a1a', style: 'flat', accent2: '#7fa39b', radius: 999, card: 'outline', motif: 'circles' },
    scriptTitleHint: 'titular editorial, claro, máximo 7 palabras',
    scriptLabelHint: 'etiqueta corta numerada, máximo 3 palabras',
    scriptVisualHint: 'planos sobrios, composición limpia',
  },
  {
    key: 'neon',
    label: 'Neón nocturno',
    note: 'Fondo casi negro con rejilla, acento cian y magenta, tipografía geométrica. Pensado para video 100 % Remotion: tecnología, apps, gaming.',
    clipSec: 8,
    transition: 'slide',
    transitionPool: ['slide', 'zoom', 'halftone'],
    transitionSec: 0.28,
    broll: false,
    kenBurns: 'medium',
    motion: 'lively',
    grain: 0.04,
    ducking: 0.4,
    letterbox: false,
    vignette: 0.3,
    scrim: 'soft',
    grade: { contrast: 1.08, saturate: 1.12, brightness: 0.96, temperature: -0.1 },
    titleStyle: 'headline',
    sceneTitles: true,
    contactStrip: false,
    musicCredit: true,
    logoOpacity: 0.9,
    accent: '#22e1ff',
    surface: { tone: 'dark', bg: '#07070f', ink: '#eef6ff', style: 'grid', accent2: '#ff3df0', display: 'geometric', radius: 18, card: 'outline', motif: 'dots' },
    scriptTitleHint: 'gancho tecnológico, directo, máximo 6 palabras',
    scriptLabelHint: 'etiqueta corta en mayúsculas, máximo 3 palabras',
    scriptVisualHint: 'pantallas, luces, interfaces, movimiento rápido',
  },
  {
    key: 'paper',
    label: 'Papel kraft',
    note: 'Fondo papel cálido, tinta marrón, tipografía con serifa y tarjetas de contorno. Pensado para video 100 % Remotion: educación, historias, artesanía.',
    clipSec: 10,
    transition: 'dissolve',
    transitionSec: 0.4,
    broll: false,
    kenBurns: 'subtle',
    motion: 'smooth',
    grain: 0.08,
    ducking: 0.4,
    letterbox: false,
    vignette: 0.1,
    scrim: 'soft',
    grade: { contrast: 1.02, saturate: 0.92, brightness: 1, temperature: 0.1 },
    titleStyle: 'whisper',
    sceneTitles: false,
    contactStrip: false,
    musicCredit: true,
    logoOpacity: 0.85,
    accent: '#b5532a',
    surface: { tone: 'light', bg: '#eadfc9', ink: '#3a2a1c', style: 'flat', accent2: '#6b7a4f', display: 'serif', radius: 8, card: 'outline', motif: 'rule' },
    scriptTitleHint: 'titular cálido y narrativo, máximo 8 palabras',
    scriptLabelHint: 'etiqueta corta tipo capítulo, máximo 3 palabras',
    scriptVisualHint: 'texturas, manos, objetos cotidianos, luz natural',
  },
  {
    key: 'brutal',
    label: 'Brutalista',
    note: 'Amarillo plano, negro puro, titulares condensados y bloques sólidos sin esquinas redondas. Pensado para video 100 % Remotion: mensajes directos, lanzamientos, moda urbana.',
    clipSec: 7,
    transition: 'wipe',
    transitionPool: ['wipe', 'blinds', 'slide'],
    transitionSec: 0.22,
    broll: false,
    kenBurns: 'off',
    motion: 'crisp',
    grain: 0.06,
    ducking: 0.4,
    letterbox: false,
    vignette: 0,
    scrim: 'soft',
    grade: { contrast: 1.12, saturate: 1.05, brightness: 1, temperature: 0 },
    titleStyle: 'headline',
    sceneTitles: true,
    contactStrip: false,
    musicCredit: true,
    logoOpacity: 1,
    accent: '#ff2a00',
    surface: { tone: 'light', bg: '#f6e83a', ink: '#0a0a0a', style: 'flat', accent2: '#0a0a0a', display: 'condensed', radius: 0, card: 'solid', motif: 'diagonal' },
    scriptTitleHint: 'frase seca y contundente, en mayúsculas, máximo 5 palabras',
    scriptLabelHint: 'etiqueta de una o dos palabras, en mayúsculas',
    scriptVisualHint: 'planos duros, contraste alto, calle, objetos grandes',
  },
  {
    key: 'pastel',
    label: 'Pastel suave',
    note: 'Fondo rosa lavanda, tinta ciruela, formas redondeadas y tarjetas translúcidas con tipografía geométrica. Pensado para video 100 % Remotion: bienestar, belleza, familia.',
    clipSec: 9,
    transition: 'dissolve',
    transitionPool: ['dissolve', 'iris', 'zoom'],
    transitionSec: 0.4,
    broll: false,
    kenBurns: 'subtle',
    motion: 'smooth',
    grain: 0.03,
    ducking: 0.4,
    letterbox: false,
    vignette: 0,
    scrim: 'soft',
    grade: { contrast: 0.98, saturate: 1.05, brightness: 1.03, temperature: 0.15 },
    titleStyle: 'whisper',
    sceneTitles: false,
    contactStrip: false,
    musicCredit: true,
    logoOpacity: 0.85,
    accent: '#ff6fa1',
    surface: { tone: 'light', bg: '#f7e8f1', ink: '#3b2a4d', style: 'flat', accent2: '#6cc5c0', display: 'geometric', radius: 30, card: 'tint', motif: 'circles' },
    scriptTitleHint: 'titular amable y cercano, máximo 7 palabras',
    scriptLabelHint: 'etiqueta corta y cálida, máximo 3 palabras',
    scriptVisualHint: 'luz suave, tonos claros, manos, plantas, cuidado',
  },
  {
    key: 'sunset',
    label: 'Atardecer retro',
    note: 'Violeta profundo con naranja y amarillo cálidos, anillos de luz y grano marcado. Pensado para video 100 % Remotion: música, eventos, nostalgia.',
    clipSec: 8,
    transition: 'clock',
    transitionPool: ['clock', 'dissolve', 'halftone'],
    transitionSec: 0.45,
    broll: false,
    kenBurns: 'medium',
    motion: 'lively',
    grain: 0.1,
    vignettePulse: true,
    ducking: 0.4,
    letterbox: false,
    vignette: 0.35,
    scrim: 'soft',
    grade: { contrast: 1.06, saturate: 1.1, brightness: 0.97, temperature: 0.3 },
    titleStyle: 'headline',
    sceneTitles: true,
    contactStrip: false,
    musicCredit: true,
    logoOpacity: 0.9,
    accent: '#ff7a3d',
    surface: { tone: 'dark', bg: '#241036', ink: '#fff0dc', style: 'glow', accent2: '#ffd23f', display: 'grotesk', radius: 14, card: 'tint', motif: 'rings' },
    scriptTitleHint: 'titular evocador y nostálgico, máximo 6 palabras',
    scriptLabelHint: 'etiqueta corta, máximo 3 palabras',
    scriptVisualHint: 'luz dorada, contraluces, texturas de película, ambiente cálido',
  },
]

export function parseVideoLookKey(raw?: unknown): VideoLookKey {
  const parsed = videoLookKeySchema.safeParse(String(raw || '').trim())
  return parsed.success ? parsed.data : DEFAULT_VIDEO_LOOK_KEY
}

export function findVideoLook(key?: string | null): VideoLook {
  const parsed = parseVideoLookKey(key)
  return VIDEO_LOOK_CATALOG.find((look) => look.key === parsed) || VIDEO_LOOK_CATALOG[0]!
}

export function resolveVideoLook(
  video: { draft?: unknown; manifest?: unknown; [key: string]: unknown },
  payload: { videoLook?: unknown },
  fallback?: unknown,
): VideoLook {
  const draft =
    video.draft && typeof video.draft === 'object'
      ? (video.draft as { videoLook?: unknown }).videoLook
      : undefined
  const manifest =
    video.manifest && typeof video.manifest === 'object'
      ? (video.manifest as { videoLook?: unknown }).videoLook
      : undefined
  const raw =
    typeof payload.videoLook === 'object' && payload.videoLook && 'key' in payload.videoLook
      ? (payload.videoLook as { key?: unknown }).key
      : payload.videoLook || draft || manifest || fallback
  return findVideoLook(typeof raw === 'string' ? raw : undefined)
}

/** Props visuales que viajan al render Remotion (sin hints de guión). */
export function remotionLookProps(look: VideoLook) {
  return {
    key: look.key,
    transition: look.transition,
    ...(look.transitionPool ? { transitionPool: look.transitionPool } : {}),
    transitionSec: look.transitionSec,
    kenBurns: look.kenBurns,
    ...(look.motion ? { motion: look.motion } : {}),
    ducking: look.ducking,
    letterbox: look.letterbox,
    vignette: look.vignette,
    ...(look.grain ? { grain: look.grain } : {}),
    ...(look.vignettePulse ? { vignettePulse: true } : {}),
    scrim: look.scrim,
    grade: look.grade,
    titleStyle: look.titleStyle,
    sceneTitles: look.sceneTitles,
    contactStrip: look.contactStrip,
    musicCredit: look.musicCredit,
    logoOpacity: look.logoOpacity,
    accent: look.accent,
    surface: look.surface,
  }
}

export type RemotionLookProps = ReturnType<typeof remotionLookProps>
