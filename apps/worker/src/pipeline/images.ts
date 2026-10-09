import { readFile, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type PocketBase from 'pocketbase'
import { canvasSize, createUpload, fetchUploadBytes, getUpload } from '@agc/shared'
import { downloadFile, jobFetchSignal } from './common.js'
import { generateImage } from './openrouter.js'

const exec = promisify(execFile)

const MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
}

export type SceneImage = {
  /** Nombre de archivo dentro de publicDir (lo que consume Remotion). */
  file: string
  source: 'ai' | 'stock' | 'card'
}

function extFor(contentType: string) {
  if (contentType.includes('png')) return '.png'
  if (contentType.includes('webp')) return '.webp'
  return '.jpg'
}

/**
 * Imagen para una escena: primero el modelo de imagen, después una foto de
 * stock con la visualQuery y por último una card SVG con el título.
 */
export async function resolveSceneImage(opts: {
  imagePrompt: string
  visualQuery: string
  title: string
  orientation: 'horizontal' | 'vertical'
  destDir: string
  stem: string
  model?: string
}): Promise<SceneImage> {
  if (opts.imagePrompt) {
    const generated = await generateImage({
      prompt: opts.imagePrompt,
      model: opts.model,
      orientation: opts.orientation,
    })
    if (generated) {
      const dest = join(opts.destDir, `${opts.stem}${extFor(generated.contentType)}`)
      await writeFile(dest, generated.bytes)
      const fitted = await conformStillToCanvas(dest, opts.orientation)
      return { file: basename(fitted), source: 'ai' }
    }
  }

  const photo = await findStockPhoto(opts.visualQuery, opts.orientation)
  if (photo) {
    const dest = join(opts.destDir, `${opts.stem}.jpg`)
    try {
      await downloadFile(photo, dest)
      return { file: basename(dest), source: 'stock' }
    } catch {
      /* cae a la card */
    }
  }

  const { w, h } = canvasSize(opts.orientation)
  return {
    file: await writeCard({
      title: opts.title,
      destDir: opts.destDir,
      stem: opts.stem,
      width: w,
      height: h,
    }),
    source: 'card',
  }
}

/**
 * Guarda la imagen de una escena como upload del proyecto para que el gate de
 * revisión la pueda mostrar y el render no tenga que volver a generarla. Las
 * cards SVG no se guardan (el bucket sólo acepta bitmaps y son deterministas).
 */
export async function persistSceneImage(
  pb: PocketBase,
  opts: {
    userId: string
    accountId: string
    videoId: string
    publicDir: string
    file: string
    label: string
    sortOrder: number
  },
): Promise<string | null> {
  const mime = MIME_BY_EXT[extname(opts.file).toLowerCase()]
  if (!mime) return null
  return persistUploadFile(pb, { ...opts, mime, fileName: opts.file })
}

/** Recupera al publicDir una imagen ya generada en una corrida anterior. */
export async function restoreSceneImage(
  pb: PocketBase,
  uploadId: string,
  destDir: string,
  stem: string,
): Promise<string | null> {
  try {
    const upload = await getUpload(pb, uploadId)
    const { bytes, contentType } = await fetchUploadBytes(pb, upload)
    const dest = join(destDir, `${stem}${extFor(contentType)}`)
    await writeFile(dest, bytes)
    return basename(dest)
  } catch (err) {
    console.warn('no se pudo recuperar la imagen:', err instanceof Error ? err.message : err)
    return null
  }
}

/**
 * Recorta la still al canvas (720×1280 o 1280×720) para que i2v no herede 1:1.
 */
export async function conformStillToCanvas(
  inputPath: string,
  orientation: 'horizontal' | 'vertical',
) {
  const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg'
  const { w, h } = canvasSize(orientation)
  const dest = join(dirname(inputPath), `${basename(inputPath, extname(inputPath))}-frame.jpg`)
  try {
    await exec(
      ffmpeg,
      [
        '-y',
        '-i',
        inputPath,
        '-vf',
        `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}`,
        '-q:v',
        '3',
        dest,
      ],
      { timeout: 30_000 },
    )
    return dest
  } catch (err) {
    console.warn('conform still omitido:', err instanceof Error ? err.message : err)
    return inputPath
  }
}

/**
 * JPEG del canvas para Seedance/Veo. Un cuadrado 1024 empuja el video a 1:1.
 */
export async function stillDataUrlForVideo(
  inputPath: string,
  destDir: string,
  orientation: 'horizontal' | 'vertical' = 'vertical',
) {
  const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg'
  const { w, h } = canvasSize(orientation)
  const dest = join(destDir, `${basename(inputPath, extname(inputPath))}-i2v.jpg`)
  try {
    await exec(
      ffmpeg,
      [
        '-y',
        '-i',
        inputPath,
        '-vf',
        `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}`,
        '-q:v',
        '3',
        dest,
      ],
      { timeout: 30_000 },
    )
    const bytes = await readFile(dest)
    return `data:image/jpeg;base64,${bytes.toString('base64')}`
  } catch (err) {
    console.warn('jpeg i2v omitido:', err instanceof Error ? err.message : err)
    const bytes = await readFile(inputPath)
    const mime =
      extname(inputPath).toLowerCase() === '.png'
        ? 'image/png'
        : extname(inputPath).toLowerCase() === '.webp'
          ? 'image/webp'
          : 'image/jpeg'
    return `data:${mime};base64,${bytes.toString('base64')}`
  }
}

export async function persistSceneAudio(
  pb: PocketBase,
  opts: {
    userId: string
    accountId: string
    videoId: string
    publicDir: string
    file: string
    label: string
    sortOrder: number
  },
): Promise<string | null> {
  const ext = extname(opts.file).toLowerCase()
  const mime = ext === '.wav' ? 'audio/wav' : ext === '.mp3' ? 'audio/mpeg' : ''
  if (!mime) return null
  return persistUploadFile(pb, { ...opts, mime, fileName: opts.file })
}

export async function persistSceneClip(
  pb: PocketBase,
  opts: {
    userId: string
    accountId: string
    videoId: string
    publicDir: string
    file: string
    label: string
    sortOrder: number
  },
): Promise<string | null> {
  if (extname(opts.file).toLowerCase() !== '.mp4') return null
  return persistUploadFile(pb, { ...opts, mime: 'video/mp4', fileName: opts.file })
}

async function persistUploadFile(
  pb: PocketBase,
  opts: {
    userId: string
    accountId: string
    videoId: string
    publicDir: string
    file: string
    fileName: string
    mime: string
    label: string
    sortOrder: number
  },
): Promise<string | null> {
  let lastError = ''
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const bytes = await readFile(join(opts.publicDir, opts.file))
      const upload = await createUpload(pb, {
        userId: opts.userId,
        accountId: opts.accountId,
        videoId: opts.videoId,
        label: opts.label,
        sortOrder: opts.sortOrder,
        file: new File([bytes], opts.fileName, { type: opts.mime }),
      })
      return upload.id
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err)
      console.warn(`persist ${opts.fileName} ${attempt}/3:`, lastError)
      if (attempt < 3) await new Promise((r) => setTimeout(r, 400 * attempt))
    }
  }
  console.warn('no se pudo guardar en PocketBase:', opts.fileName, lastError)
  return null
}

export async function restoreSceneClip(
  pb: PocketBase,
  uploadId: string,
  destDir: string,
  stem: string,
): Promise<string | null> {
  try {
    const upload = await getUpload(pb, uploadId)
    const { bytes } = await fetchUploadBytes(pb, upload)
    const dest = join(destDir, `${stem}.mp4`)
    await writeFile(dest, bytes)
    return basename(dest)
  } catch (err) {
    console.warn('no se pudo recuperar el clip:', err instanceof Error ? err.message : err)
    return null
  }
}

/** Foto fija de stock: Pexels photos y, si no hay clave o resultados, Pixabay. */
export async function findStockPhoto(
  query: string,
  orientation: 'horizontal' | 'vertical',
): Promise<string | null> {
  const pexelsKey = process.env.PEXELS_API_KEY
  if (pexelsKey && query) {
    try {
      const url = new URL('https://api.pexels.com/v1/search')
      url.searchParams.set('query', query)
      url.searchParams.set('per_page', '5')
      url.searchParams.set('orientation', orientation === 'vertical' ? 'portrait' : 'landscape')
      const res = await fetch(url, {
        headers: { Authorization: pexelsKey },
        signal: jobFetchSignal(20_000),
      })
      if (res.ok) {
        const data = (await res.json()) as {
          photos?: { src?: { large2x?: string; large?: string; original?: string } }[]
        }
        const src = data.photos?.[0]?.src
        const link = src?.large2x || src?.large || src?.original
        if (link) return link
      }
    } catch {
      /* sigue con pixabay */
    }
  }

  const pixabayKey = process.env.PIXABAY_API_KEY
  if (pixabayKey && query) {
    try {
      const url = new URL('https://pixabay.com/api/')
      url.searchParams.set('key', pixabayKey)
      url.searchParams.set('q', query)
      url.searchParams.set('per_page', '5')
      url.searchParams.set('image_type', 'photo')
      url.searchParams.set('safesearch', 'true')
      url.searchParams.set('orientation', orientation === 'vertical' ? 'vertical' : 'horizontal')
      const res = await fetch(url, { signal: jobFetchSignal(20_000) })
      if (res.ok) {
        const data = (await res.json()) as {
          hits?: { largeImageURL?: string; webformatURL?: string }[]
        }
        const hit = data.hits?.[0]
        const link = hit?.largeImageURL || hit?.webformatURL
        if (link) return link
      }
    } catch {
      /* sin foto */
    }
  }
  return null
}

/** Card SVG (Remotion Img la renderiza) como último recurso visual. */
export async function writeCard(opts: {
  title: string
  destDir: string
  stem: string
  width?: number
  height?: number
}) {
  const width = opts.width ?? 1280
  const height = opts.height ?? 720
  const lines = wrap(opts.title || 'agc', 22).slice(0, 4)
  const fontSize = Math.round(Math.min(width, height) * 0.09)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <radialGradient id="g" cx="18%" cy="10%" r="120%">
      <stop offset="0%" stop-color="#5a2a1c"/>
      <stop offset="55%" stop-color="#191411"/>
      <stop offset="100%" stop-color="#0b0b0b"/>
    </radialGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#g)"/>
  <g font-family="system-ui, sans-serif" font-size="${fontSize}" font-weight="700" fill="#f5f5f5">
${lines
  .map(
    (line, i) =>
      `    <text x="${Math.round(width * 0.08)}" y="${
        Math.round(height * 0.5) + (i - (lines.length - 1) / 2) * Math.round(fontSize * 1.15)
      }">${escapeXml(line)}</text>`,
  )
  .join('\n')}
  </g>
</svg>`
  const dest = join(opts.destDir, `${opts.stem}.svg`)
  await writeFile(dest, svg, 'utf8')
  return basename(dest)
}

function wrap(text: string, maxChars: number) {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    if (!current) current = word
    else if (`${current} ${word}`.length <= maxChars) current = `${current} ${word}`
    else {
      lines.push(current)
      current = word
    }
  }
  if (current) lines.push(current)
  return lines
}

function escapeXml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}
