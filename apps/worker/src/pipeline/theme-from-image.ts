import { visionJson, type VisionImage } from './openrouter.js'
import { isJobStoppedError } from './common.js'

/** Tema que Remotion aplica a las escenas gráficas: acento + `surface` del look. */
export type ThemeOverride = {
  accent: string
  surface: {
    tone: 'dark' | 'light'
    bg: string
    ink: string
    style: 'glow' | 'grid' | 'flat'
    accent2?: string
    display: 'sans' | 'condensed'
    radius: number
    card: 'tint' | 'solid' | 'outline'
    motif: 'none' | 'rings' | 'circles'
  }
}

const HEX = /^#[0-9a-f]{6}$/i

function hex(value: unknown): string | null {
  const raw = String(value ?? '').trim()
  const full = /^#[0-9a-f]{3}$/i.test(raw) ? `#${[...raw.slice(1)].map((c) => c + c).join('')}` : raw
  return HEX.test(full) ? full.toLowerCase() : null
}

function luminance(color: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(color.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

/**
 * Convierte lo que devolvió el modelo en un tema seguro: colores válidos y legibles,
 * valores de catálogo y esquinas acotadas. Devuelve null si ni el fondo es utilizable.
 */
export function sanitizeTheme(raw: Record<string, unknown> | undefined): ThemeOverride | null {
  const bg = hex(raw?.bg)
  if (!bg) return null
  const dark = luminance(bg) < 0.25
  let ink = hex(raw?.ink) || (dark ? '#f4f0e8' : '#1a1a1a')
  if (contrast(ink, bg) < 4.5) ink = dark ? '#f4f0e8' : '#1a1a1a'
  let accent = hex(raw?.accent) || ink
  if (contrast(accent, bg) < 1.5) accent = ink
  let accent2 = hex(raw?.accent2) || undefined
  if (accent2 && contrast(accent2, bg) < 1.4) accent2 = undefined
  const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
    allowed.includes(value as T) ? (value as T) : fallback
  const radius = Number(raw?.radius)
  return {
    accent,
    surface: {
      tone: dark ? 'dark' : 'light',
      bg,
      ink,
      style: pick(raw?.style, ['glow', 'grid', 'flat'] as const, 'flat'),
      ...(accent2 ? { accent2 } : {}),
      display: pick(raw?.display, ['sans', 'condensed'] as const, 'sans'),
      radius: Number.isFinite(radius) ? Math.max(0, Math.min(999, Math.round(radius))) : 18,
      card: pick(raw?.card, ['tint', 'solid', 'outline'] as const, 'tint'),
      motif: pick(raw?.motif, ['none', 'rings', 'circles'] as const, 'none'),
    },
  }
}

/** Pide al modelo de visión el tema de una imagen de referencia (captura, diseño, infografía). */
export async function themeFromImage(image: VisionImage): Promise<ThemeOverride | null> {
  const prompt = `Analiza esta imagen de referencia de diseño y extrae su estilo visual para animar un video con gráficos.

Responde SOLO JSON con estas claves:
{
  "bg": color de fondo dominante en hex (#rrggbb),
  "ink": color del texto principal en hex,
  "accent": color de acento principal en hex (el más llamativo),
  "accent2": segundo color de la paleta en hex, o null,
  "style": "flat" (fondo liso) | "glow" (degradado con luces) | "grid" (rejilla),
  "display": "condensed" si los titulares son tipografía condensada muy alta en mayúsculas, si no "sans",
  "card": "solid" si usa bloques de color rellenos, "outline" si usa solo contornos finos, "tint" si usa tarjetas translúcidas,
  "radius": esquinas de las tarjetas en px (0 a 999; 999 = totalmente redondas),
  "motif": "circles" si hay círculos grandes de color como elemento gráfico, "rings" si hay anillos finos decorativos, si no "none"
}
Usa los colores reales que ves; no inventes una paleta.`
  try {
    const raw = await visionJson<Record<string, unknown>>({
      prompt,
      images: [image],
      model: process.env.OPENROUTER_VISION_MODEL || 'google/gemini-3.8-flash',
      temperature: 0,
      timeoutMs: 60_000,
    })
    return sanitizeTheme(raw)
  } catch (err) {
    if (isJobStoppedError(err)) throw err
    console.warn('tema desde imagen falló · se usa el look elegido:', err instanceof Error ? err.message : err)
    return null
  }
}
