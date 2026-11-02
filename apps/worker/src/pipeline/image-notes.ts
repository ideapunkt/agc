import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { visionJson, type VisionImage } from './openrouter.js'
import { isJobStoppedError } from './common.js'

const exec = promisify(execFile)

/**
 * Data URL JPEG de máx 1024 px para el modelo de visión. Las miniaturas de PocketBase ya no
 * existen (migración 012), así que se reduce aquí; si ffmpeg falla se manda el original.
 */
export async function toVisionDataUrl(bytes: Buffer, contentType: string): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'agc-vision-'))
  try {
    const input = join(dir, 'in')
    const output = join(dir, 'out.jpg')
    await writeFile(input, bytes)
    await exec(
      process.env.FFMPEG_PATH || 'ffmpeg',
      ['-y', '-i', input, '-vf', 'scale=1024:1024:force_original_aspect_ratio=decrease', '-frames:v', '1', '-q:v', '4', output],
      { timeout: 30_000 },
    )
    return `data:image/jpeg;base64,${(await readFile(output)).toString('base64')}`
  } catch {
    return `data:${contentType};base64,${bytes.toString('base64')}`
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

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
