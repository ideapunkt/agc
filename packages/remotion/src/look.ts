import type { VideoLookProps } from './types'

export const INTRO_FRAMES = 48

export const OUTRO_FRAMES = 96

export const VIDEO_FPS = 24

export const DEFAULT_LOOK: Required<
  Pick<
    VideoLookProps,
    | 'transition'
    | 'transitionSec'
    | 'kenBurns'
    | 'ducking'
    | 'letterbox'
    | 'vignette'
    | 'scrim'
    | 'titleStyle'
    | 'sceneTitles'
    | 'contactStrip'
    | 'musicCredit'
    | 'logoOpacity'
    | 'accent'
    | 'surface'
  >
> & { grade: { contrast: number; saturate: number; brightness: number; temperature: number } } = {
  transition: 'cut',
  transitionSec: 0,
  kenBurns: 'subtle',
  ducking: 0.4,
  letterbox: false,
  vignette: 0.28,
  scrim: 'soft',
  grade: { contrast: 1.06, saturate: 0.94, brightness: 0.98, temperature: 0 },
  titleStyle: 'lower-third',
  sceneTitles: true,
  contactStrip: false,
  musicCredit: true,
  logoOpacity: 0.9,
  accent: '#c45c26',
  surface: { tone: 'dark', bg: '#0d0d10', ink: '#f4f0e8', style: 'glow' },
}

export function resolveLook(raw?: VideoLookProps) {
  return {
    ...DEFAULT_LOOK,
    ...raw,
    grade: { ...DEFAULT_LOOK.grade, ...raw?.grade },
  }
}

export function bumperExtra(mode?: string) {
  if (mode === 'in_out') return INTRO_FRAMES + OUTRO_FRAMES
  if (mode === 'out') return OUTRO_FRAMES
  return 0
}

export type ResolvedLook = ReturnType<typeof resolveLook>

/** Look de un gráfico que va sobre foto o video: siempre tinta clara sobre fondo oscuro, aunque el look sea claro. */
export function lookOverMedia(look: ResolvedLook): ResolvedLook {
  return look.surface.tone === 'light'
    ? { ...look, surface: { ...look.surface, tone: 'dark', ink: '#f7f4ee', bg: '#101010' } }
    : look
}
