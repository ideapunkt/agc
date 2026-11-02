import { visionJson, type VisionImage } from './openrouter.js'
import { isJobStoppedError } from './common.js'

export type ImageNote = { label: string; notes: string }

function clip(value: unknown, max: number) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
}

/**
 * Describe cada imagen propia para que el planificador sepa qué muestra (qué es y para qué sirve).
 * Si la visión falla devuelve notas vacías: el video sigue, solo que sin criterio para elegir imágenes.
 */
export async function describeImages(opts: {
  images: VisionImage[]
  language: string
  brief: string
}): Promise<ImageNote[]> {
  const empty = opts.images.map(() => ({ label: '', notes: '' }))
  if (!opts.images.length) return empty
  const prompt = `Recibes ${opts.images.length} imágenes que subió el cliente para un video animado. Describe cada una en ${opts.language}, sin inventar lo que no se ve.

Pedido del cliente (contexto): ${opts.brief.slice(0, 600)}

Para cada imagen:
- label: qué es, máx 4 palabras (ej. "Logo del producto", "Captura de la app", "Fachada").
- notes: lo visible y útil para una escena, máx 20 palabras.

Responde SOLO JSON: { "images": [{ "index": number, "label": string, "notes": string }] }
index es 0-based según el orden enviado.`
  try {
    const parsed = await visionJson<{ images?: { index?: number; label?: string; notes?: string }[] }>({
      prompt,
      images: opts.images,
      model: process.env.OPENROUTER_VISION_MODEL || 'google/gemini-3.8-flash',
      timeoutMs: 60_000,
    })
    const out = [...empty]
    for (const row of parsed.images || []) {
      const i = Number(row.index)
      if (Number.isInteger(i) && i >= 0 && i < out.length) {
        out[i] = { label: clip(row.label, 40), notes: clip(row.notes, 140) }
      }
    }
    return out
  } catch (err) {
    if (isJobStoppedError(err)) throw err
    console.warn('visión de imágenes falló · sin descripciones:', err instanceof Error ? err.message : err)
    return empty
  }
}
