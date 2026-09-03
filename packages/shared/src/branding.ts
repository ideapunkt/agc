import { z } from 'zod'
import { canvasSize } from './captions'

export const BUMPER_MODES = ['none', 'in_out', 'out'] as const
export type BumperMode = (typeof BUMPER_MODES)[number]

export const BUMPER_CATALOG: { key: BumperMode; label: string; note: string }[] = [
  { key: 'none', label: 'Sin cortinillas', note: 'Empieza y termina en el contenido' },
  { key: 'out', label: 'Solo salida', note: 'Pack shot al cierre' },
  { key: 'in_out', label: 'Entrada y salida', note: 'Apertura + pack shot' },
]

const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/

export const BUMPER_COLOR_PRESETS = [
  { key: 'ink', hex: '#0c0c0c', label: 'Negro' },
  { key: 'slate', hex: '#1a2228', label: 'Pizarra' },
  { key: 'rust', hex: '#b44a1e', label: 'Óxido' },
  { key: 'paper', hex: '#eeeae2', label: 'Papel' },
  { key: 'navy', hex: '#102030', label: 'Marino' },
] as const

export const bumperLookSchema = z.object({
  bgColor: z.string().regex(HEX_COLOR).default('#0c0c0c'),
  /** Porcentaje del lado corto del cuadro (12–80). 32 ≈ pack shot actual. */
  logoSizePct: z.number().min(12).max(80).default(32),
  /** Tamaño de URL/teléfono en % del lado corto (3–12). 6 ≈ el doble del pack shot viejo. */
  contactSizePct: z.number().min(3).max(12).default(6),
})

export type BumperLook = z.infer<typeof bumperLookSchema>

export const DEFAULT_BUMPER_LOOK: BumperLook = {
  bgColor: '#0c0c0c',
  logoSizePct: 32,
  contactSizePct: 6,
}

export function normalizeHexColor(raw?: string | null) {
  const value = String(raw || '').trim()
  if (HEX_COLOR.test(value)) return value.toLowerCase()
  const short = value.match(/^#([0-9A-Fa-f]{3})$/)
  if (short) {
    const [r, g, b] = short[1]!.split('')
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase()
  }
  return ''
}

export function parseBumperLook(raw?: unknown): BumperLook {
  const source =
    raw && typeof raw === 'object'
      ? {
          bgColor: normalizeHexColor((raw as { bgColor?: string }).bgColor) || undefined,
          logoSizePct: (raw as { logoSizePct?: unknown }).logoSizePct,
          contactSizePct: (raw as { contactSizePct?: unknown }).contactSizePct,
        }
      : raw
  const parsed = bumperLookSchema.safeParse(source)
  if (!parsed.success) return { ...DEFAULT_BUMPER_LOOK }
  return {
    bgColor: parsed.data.bgColor.toLowerCase(),
    logoSizePct: parsed.data.logoSizePct,
    contactSizePct: parsed.data.contactSizePct,
  }
}

export function bumperLookFromFields(fields: {
  bgColor?: string
  logoSizePct?: string | number
  contactSizePct?: string | number
}): BumperLook {
  const size = typeof fields.logoSizePct === 'number' ? fields.logoSizePct : Number(fields.logoSizePct)
  const contact =
    typeof fields.contactSizePct === 'number' ? fields.contactSizePct : Number(fields.contactSizePct)
  return parseBumperLook({
    bgColor: normalizeHexColor(fields.bgColor) || DEFAULT_BUMPER_LOOK.bgColor,
    logoSizePct: Number.isFinite(size) && size > 0 ? size : DEFAULT_BUMPER_LOOK.logoSizePct,
    contactSizePct:
      Number.isFinite(contact) && contact > 0 ? contact : DEFAULT_BUMPER_LOOK.contactSizePct,
  })
}

export function bumperLogoPx(look: BumperLook, orientation: 'horizontal' | 'vertical') {
  const { w, h } = canvasSize(orientation)
  return Math.max(48, Math.round(Math.min(w, h) * (look.logoSizePct / 100)))
}

export function bumperContactPx(look: BumperLook, orientation: 'horizontal' | 'vertical') {
  const { w, h } = canvasSize(orientation)
  return Math.max(18, Math.round(Math.min(w, h) * (look.contactSizePct / 100)))
}

/** Color lavfi de ffmpeg: 0xRRGGBB */
export function bumperFfmpegColor(look: BumperLook) {
  return `0x${parseBumperLook(look).bgColor.slice(1)}`
}

/** Tinta para contacto y nombre según el fondo. */
export function bumperInkColor(bgColor: string) {
  const hex = normalizeHexColor(bgColor) || DEFAULT_BUMPER_LOOK.bgColor
  const n = Number.parseInt(hex.slice(1), 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  const luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
  return luminance > 0.58 ? '#1a1814' : '#f4f0e8'
}

export function resolveBumperLook(
  video: { draft?: unknown; manifest?: unknown; [key: string]: unknown },
  payload: { bumperLook?: unknown },
  fallback?: unknown,
): BumperLook {
  const draft =
    video.draft && typeof video.draft === 'object'
      ? (video.draft as { bumperLook?: unknown }).bumperLook
      : undefined
  const manifest =
    video.manifest && typeof video.manifest === 'object'
      ? (video.manifest as { bumperLook?: unknown }).bumperLook
      : undefined
  return parseBumperLook(payload.bumperLook || draft || manifest || fallback)
}

export const DEFAULT_BUMPER: BumperMode = 'out'
export const INTRO_FRAMES = 48
export const OUTRO_FRAMES = 72

export function findBumper(key?: string | null): BumperMode {
  const k = String(key || '').trim()
  return (BUMPER_MODES as readonly string[]).includes(k) ? (k as BumperMode) : DEFAULT_BUMPER
}

export function bumperExtraFrames(mode?: string | null) {
  const bumper = findBumper(mode)
  if (bumper === 'in_out') return INTRO_FRAMES + OUTRO_FRAMES
  if (bumper === 'out') return OUTRO_FRAMES
  return 0
}

export function normalizeContactUrl(raw?: string | null) {
  const value = String(raw || '').trim()
  if (!value) return ''
  if (/^https?:\/\//i.test(value)) return value.slice(0, 200)
  return `https://${value}`.slice(0, 200)
}

export function normalizeContactPhone(raw?: string | null) {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 40)
}

export function displayContactUrl(url: string) {
  return url.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
}
