/**
 * Tokens de layout: posiciones, tamaños y márgenes de cada capa, por orientación.
 * Es el único lugar que hay que tocar para ajustar el layout a mano; la lógica de
 * animación vive en `motion.ts` y en las capas.
 */
export type Layout = {
  logo: { right: number; top: number; width: number; maxHeight: number }
  contact: { side: number; bottom: number; fontSize: number }
  caption: { side: number; edge: number; edgeLetterbox: number; contactLift: number }
  letterbox: { barHeight: string }
  sceneTitle: { top: number; topLetterbox: number; side: number; fontSize: number; fontSizeHeadline: number }
  headline: { side: number; top: string; fontSize: number }
  whisper: { side: number; bottom: string; fontSize: number }
  lowerThird: { left: number; right: number; top: number; fontSize: number }
  scene: {
    padX: number
    top: string
    bottom: string
    label: number
    title: number
    body: number
    stat: number
    gap: number
  }
  bumper: {
    gap: number
    padding: number
    contactMaxWidth: string
    creditMarginTop: number
    creditMaxWidth: string
    creditFontSize: number
    licenseFontSize: number
  }
}

export const LAYOUT_HORIZONTAL: Layout = {
  logo: { right: 40, top: 28, width: 200, maxHeight: 128 },
  contact: { side: 48, bottom: 28, fontSize: 15 },
  caption: { side: 56, edge: 56, edgeLetterbox: 96, contactLift: 36 },
  letterbox: { barHeight: '10%' },
  sceneTitle: { top: 48, topLetterbox: 72, side: 48, fontSize: 18, fontSizeHeadline: 20 },
  headline: { side: 48, top: '22%', fontSize: 44 },
  whisper: { side: 64, bottom: '16%', fontSize: 32 },
  lowerThird: { left: 48, right: 280, top: 48, fontSize: 36 },
  scene: { padX: 96, top: '12%', bottom: '26%', label: 18, title: 64, body: 36, stat: 190, gap: 22 },
  bumper: {
    gap: 18,
    padding: 40,
    contactMaxWidth: '28ch',
    creditMarginTop: 6,
    creditMaxWidth: '36ch',
    creditFontSize: 14,
    licenseFontSize: 12,
  },
}

export const LAYOUT_VERTICAL: Layout = {
  logo: { right: 28, top: 32, width: 168, maxHeight: 112 },
  contact: { side: 28, bottom: 36, fontSize: 16 },
  caption: { side: 32, edge: 72, edgeLetterbox: 110, contactLift: 36 },
  letterbox: { barHeight: '7%' },
  sceneTitle: { top: 56, topLetterbox: 88, side: 32, fontSize: 18, fontSizeHeadline: 22 },
  headline: { side: 28, top: '18%', fontSize: 40 },
  whisper: { side: 36, bottom: '18%', fontSize: 28 },
  lowerThird: { left: 28, right: 200, top: 64, fontSize: 30 },
  scene: { padX: 56, top: '14%', bottom: '28%', label: 18, title: 56, body: 34, stat: 200, gap: 20 },
  bumper: {
    gap: 22,
    padding: 48,
    contactMaxWidth: '16ch',
    creditMarginTop: 8,
    creditMaxWidth: '22ch',
    creditFontSize: 15,
    licenseFontSize: 13,
  },
}

export function layoutFor(vertical: boolean): Layout {
  return vertical ? LAYOUT_VERTICAL : LAYOUT_HORIZONTAL
}
