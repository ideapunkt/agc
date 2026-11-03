import { z } from 'zod'

export const VIDEO_CANVAS = {
  vertical: { w: 720, h: 1280 },
  horizontal: { w: 1280, h: 720 },
} as const

export const CAPTION_FONTS = [
  {
    key: 'look',
    label: 'Como el look',
    /** El montaje con Remotion usa la tipografía del look; el requemado con ffmpeg no puede y cae a sans. */
    assName: 'sans-serif',
    css: 'ui-sans-serif, system-ui, sans-serif',
  },
  {
    key: 'sans',
    label: 'Sans',
    assName: 'sans-serif',
    css: 'ui-sans-serif, system-ui, sans-serif',
  },
  {
    key: 'serif',
    label: 'Serif',
    assName: 'serif',
    css: 'ui-serif, Georgia, "Times New Roman", serif',
  },
  {
    key: 'mono',
    label: 'Mono',
    assName: 'monospace',
    css: 'ui-monospace, "Liberation Mono", monospace',
  },
] as const

export const CAPTION_PLACEMENTS = [
  { key: 'bottom', label: 'Abajo', alignment: 2 as const },
  { key: 'center', label: 'Centro', alignment: 5 as const },
  { key: 'top', label: 'Arriba', alignment: 8 as const },
] as const

export const captionFontKeySchema = z.enum(['look', 'sans', 'serif', 'mono'])
export const captionPlacementKeySchema = z.enum(['bottom', 'center', 'top'])

export const captionLookSchema = z.object({
  font: captionFontKeySchema.default('look'),
  /** Porcentaje del lado corto del cuadro (2–10). 4 ≈ subtítulo de redes. */
  sizePct: z.number().min(2).max(10).default(4),
  placement: captionPlacementKeySchema.default('bottom'),
  /** Resalta la palabra que se está diciendo (necesita tiempos por palabra; si no los hay, se ignora). */
  highlight: z.boolean().default(true),
})

export type CaptionLook = z.infer<typeof captionLookSchema>
export type CaptionFontKey = z.infer<typeof captionFontKeySchema>
export type CaptionPlacementKey = z.infer<typeof captionPlacementKeySchema>

export const DEFAULT_CAPTION_LOOK: CaptionLook = {
  font: 'look',
  sizePct: 4,
  placement: 'bottom',
  highlight: true,
}

export function parseCaptionLook(raw: unknown): CaptionLook {
  const parsed = captionLookSchema.safeParse(raw)
  if (!parsed.success) return { ...DEFAULT_CAPTION_LOOK }
  return {
    font: parsed.data.font,
    sizePct: parsed.data.sizePct,
    placement: parsed.data.placement,
    highlight: parsed.data.highlight,
  }
}

export function captionLookFromFields(fields: {
  font?: string
  sizePct?: string | number
  placement?: string
  /** '0' apaga el resaltado; cualquier otro valor (o vacío) lo deja encendido. */
  highlight?: string | boolean
}): CaptionLook {
  const size = typeof fields.sizePct === 'number' ? fields.sizePct : Number(fields.sizePct)
  return parseCaptionLook({
    font: fields.font || DEFAULT_CAPTION_LOOK.font,
    sizePct: Number.isFinite(size) && size > 0 ? size : DEFAULT_CAPTION_LOOK.sizePct,
    placement: fields.placement || DEFAULT_CAPTION_LOOK.placement,
    highlight: !(fields.highlight === false || fields.highlight === '0'),
  })
}

export function canvasSize(orientation: 'horizontal' | 'vertical') {
  return VIDEO_CANVAS[orientation]
}

export function captionFontPx(look: CaptionLook, orientation: 'horizontal' | 'vertical') {
  const { w, h } = canvasSize(orientation)
  return Math.max(14, Math.round(Math.min(w, h) * (look.sizePct / 100)))
}

export function captionMarginPx(look: CaptionLook, orientation: 'horizontal' | 'vertical') {
  if (look.placement === 'center') return 0
  const { h } = canvasSize(orientation)
  return Math.round(h * (orientation === 'vertical' ? 0.08 : 0.07))
}

export function findCaptionFont(key: string) {
  return CAPTION_FONTS.find((font) => font.key === key) || CAPTION_FONTS[0]!
}

export function findCaptionPlacement(key: string) {
  return CAPTION_PLACEMENTS.find((row) => row.key === key) || CAPTION_PLACEMENTS[0]!
}

/** ASS con PlayRes = canvas, para que FontSize sea píxeles reales y no se escale 4×. */
export function srtToAss(
  srt: string,
  look: CaptionLook,
  orientation: 'horizontal' | 'vertical',
): string {
  const { w, h } = canvasSize(orientation)
  const font = findCaptionFont(look.font)
  const place = findCaptionPlacement(look.placement)
  const fontSize = captionFontPx(look, orientation)
  const marginV = captionMarginPx(look, orientation)
  const events = parseSrtCues(srt)
    .map((cue) => {
      const text = escapeAssText(cue.text)
      return `Dialogue: 0,${srtTimeToAss(cue.start)},${srtTimeToAss(cue.end)},Default,,0,0,0,,${text}`
    })
    .join('\n')

  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${w}
PlayResY: ${h}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,${font.assName},${fontSize},&H00FFFFFF,&H000000FF,&H80000000,&H80000000,0,0,0,0,100,100,0,0,3,2,0,${place.alignment},48,48,${marginV},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${events}
`
}

function parseSrtCues(srt: string): { start: string; end: string; text: string }[] {
  const blocks = srt.replace(/^\uFEFF/, '').trim().split(/\r?\n\r?\n/)
  const cues: { start: string; end: string; text: string }[] = []
  for (const block of blocks) {
    const lines = block.split(/\r?\n/).filter((line) => line.trim().length)
    if (lines.length < 2) continue
    const timeLine = lines[0]!.includes('-->') ? lines[0]! : lines[1]
    if (!timeLine || !timeLine.includes('-->')) continue
    const [start, end] = timeLine.split('-->').map((part) => part.trim())
    if (!start || !end) continue
    const textLines = lines[0]!.includes('-->') ? lines.slice(1) : lines.slice(2)
    const text = textLines.join('\n').trim()
    if (!text) continue
    cues.push({ start, end, text })
  }
  return cues
}

function srtTimeToAss(value: string) {
  const match = value.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/)
  if (!match) return '0:00:00.00'
  const hours = Number(match[1])
  const minutes = match[2]!.padStart(2, '0')
  const seconds = match[3]!.padStart(2, '0')
  const centis = match[4]!.padEnd(3, '0').slice(0, 2)
  return `${hours}:${minutes}:${seconds}.${centis}`
}

function escapeAssText(text: string) {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/[{}]/g, '')
    .replace(/\n/g, '\\N')
}
