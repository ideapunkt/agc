import { loadFont as loadBebas } from '@remotion/google-fonts/BebasNeue'
import { loadFont as loadCormorant } from '@remotion/google-fonts/CormorantGaramond'
import { loadFont as loadPlayfair } from '@remotion/google-fonts/PlayfairDisplay'
import { loadFont as loadPoppins } from '@remotion/google-fonts/Poppins'
import { loadFont as loadSpaceGrotesk } from '@remotion/google-fonts/SpaceGrotesk'
import { loadFont as loadSpaceMono } from '@remotion/google-fonts/SpaceMono'

/** Tipografía de las escenas gráficas de un look (`surface.display`). */
export type DisplayFont = 'sans' | 'condensed' | 'serif' | 'geometric' | 'elegant' | 'mono' | 'grotesk'

export const SANS = 'ui-sans-serif, system-ui, sans-serif'

type Def = {
  /** Descarga la fuente (solo latín) y devuelve su familia. Falla sin red: entonces vale la pila de respaldo. */
  load: () => string
  fallback: string
  /** Titulares en mayúsculas (la fuente está pensada para eso). */
  upper: boolean
  /** Nombre que identifica la familia dentro de la cadena resultante. */
  marker: string
}

const latin = { subsets: ['latin' as const] }

const DEFS: Record<Exclude<DisplayFont, 'sans'>, Def> = {
  condensed: {
    load: () => loadBebas('normal', { weights: ['400'], ...latin }).fontFamily,
    fallback: '"Bebas Neue", "Oswald", Impact, "Arial Narrow", sans-serif',
    upper: true,
    marker: 'Bebas Neue',
  },
  serif: {
    load: () => loadPlayfair('normal', { weights: ['600', '800'], ...latin }).fontFamily,
    fallback: '"Playfair Display", "Times New Roman", Georgia, serif',
    upper: false,
    marker: 'Playfair Display',
  },
  geometric: {
    load: () => loadPoppins('normal', { weights: ['600', '800'], ...latin }).fontFamily,
    fallback: 'Poppins, "Helvetica Neue", Arial, sans-serif',
    upper: false,
    marker: 'Poppins',
  },
  elegant: {
    load: () => loadCormorant('normal', { weights: ['500', '700'], ...latin }).fontFamily,
    fallback: '"Cormorant Garamond", Garamond, Georgia, serif',
    upper: true,
    marker: 'Cormorant Garamond',
  },
  mono: {
    load: () => loadSpaceMono('normal', { weights: ['400', '700'], ...latin }).fontFamily,
    fallback: '"Space Mono", ui-monospace, "Liberation Mono", monospace',
    upper: false,
    marker: 'Space Mono',
  },
  grotesk: {
    load: () => loadSpaceGrotesk('normal', { weights: ['500', '700'], ...latin }).fontFamily,
    fallback: '"Space Grotesk", "Helvetica Neue", Arial, sans-serif',
    upper: false,
    marker: 'Space Grotesk',
  },
}

/** Pila CSS de una tipografía de look. Solo se descarga la que el look pide. */
export function fontStack(display?: string): string {
  const def = DEFS[display as keyof typeof DEFS]
  if (!def) return SANS
  try {
    return `${def.load()}, ${def.fallback}`
  } catch {
    return def.fallback
  }
}

/** ¿La pila resultante es de una fuente de titulares en mayúsculas? */
export function isUppercaseFont(font: string): boolean {
  return Object.values(DEFS).some((def) => def.upper && font.includes(def.marker))
}
