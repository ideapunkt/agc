import { canvasSize, snapClipSec } from '@agc/shared'
import { jobFetchSignal, jobRunSignal, rethrowFetchAbort } from './common.js'

const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions'

export type VisionImage = { dataUrl: string; note?: string }

type ChatMessage = {
  role: 'system' | 'user'
  content:
    | string
    | Array<
        | { type: 'text'; text: string }
        | { type: 'image_url'; image_url: { url: string } }
      >
}

function apiKey() {
  const key = process.env.OPENROUTER_API_KEY
  if (!key) throw new Error('Falta OPENROUTER_API_KEY')
  return key
}

function headers() {
  return {
    Authorization: `Bearer ${apiKey()}`,
    'Content-Type': 'application/json',
    'HTTP-Referer': process.env.APP_URL || 'http://localhost:3000',
    'X-Title': 'agc',
  }
}

async function callOpenRouter(body: Record<string, unknown>, timeoutMs = 180_000) {
  let res: Response
  try {
    res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(body),
      signal: jobFetchSignal(timeoutMs),
    })
  } catch (err) {
    rethrowFetchAbort(err, `OpenRouter tardó más de ${Math.round(timeoutMs / 1000)}s`)
  }
  if (!res.ok) {
    throw new Error(`OpenRouter ${res.status}: ${(await res.text()).slice(0, 400)}`)
  }
  return (await res.json()) as {
    choices?: {
      message?: {
        content?: string | Array<{ type?: string; text?: string }>
        images?: { image_url?: { url?: string }; url?: string }[]
      }
    }[]
    usage?: { prompt_tokens?: number; completion_tokens?: number }
  }
}

function textFromChoice(body: Awaited<ReturnType<typeof callOpenRouter>>) {
  const content = body.choices?.[0]?.message?.content
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .map((part) => (part.type === 'text' ? part.text || '' : ''))
      .join('')
      .trim()
  }
  return ''
}

function parseJson<T>(raw: string): T {
  const trimmed = raw.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim()
  const start = trimmed.search(/[[{]/)
  const end = Math.max(trimmed.lastIndexOf('}'), trimmed.lastIndexOf(']'))
  const slice = start >= 0 && end > start ? trimmed.slice(start, end + 1) : trimmed
  return JSON.parse(slice) as T
}

/** Chat de texto que devuelve JSON estricto. */
export async function chatJson<T>(opts: {
  prompt: string
  system?: string
  model?: string
  temperature?: number
  timeoutMs?: number
}): Promise<T> {
  const body = await callOpenRouter(
    {
      model: opts.model || process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini',
      temperature: opts.temperature ?? 0.35,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: opts.system || 'Devuelves únicamente JSON válido.' },
        { role: 'user', content: opts.prompt },
      ] satisfies ChatMessage[],
    },
    opts.timeoutMs ?? 60_000,
  )
  const text = textFromChoice(body)
  if (!text) throw new Error('OpenRouter no devolvió contenido')
  return parseJson<T>(text)
}

/** Chat multimodal: describe/ordena imágenes y devuelve JSON. */
export async function visionJson<T>(opts: {
  prompt: string
  images: VisionImage[]
  system?: string
  model?: string
  temperature?: number
  timeoutMs?: number
}): Promise<T> {
  const content: Extract<ChatMessage['content'], unknown[]> = [
    { type: 'text', text: opts.prompt },
  ]
  opts.images.forEach((image, i) => {
    content.push({ type: 'text', text: `Imagen ${i + 1}${image.note ? ` · ${image.note}` : ''}` })
    content.push({ type: 'image_url', image_url: { url: image.dataUrl } })
  })

  const body = await callOpenRouter(
    {
      model: opts.model || process.env.OPENROUTER_VISION_MODEL || process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini',
      temperature: opts.temperature ?? 0.2,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: opts.system || 'Devuelves únicamente JSON válido.' },
        { role: 'user', content },
      ] satisfies ChatMessage[],
    },
    opts.timeoutMs ?? 90_000,
  )
  const text = textFromChoice(body)
  if (!text) throw new Error('OpenRouter vision no devolvió contenido')
  return parseJson<T>(text)
}

export type GeneratedImage = { bytes: Buffer; contentType: string }

/**
 * Genera una imagen con el modelo de imagen de OpenRouter (Gemini image por
 * defecto). Devuelve null si el modelo no responde con imagen: el llamador
 * decide el fallback (foto de stock o card sin imagen).
 */
export async function generateImage(opts: {
  prompt: string
  model?: string
  orientation?: 'horizontal' | 'vertical'
  /** Retrato de identidad. La cara se conserva; el prompt cambia ropa, lugar y fondo. */
  referenceDataUrls?: string[]
}): Promise<GeneratedImage | null> {
  const model = opts.model || process.env.OPENROUTER_IMAGE_MODEL || 'google/gemini-2.5-flash-image'
  const extra = opts.orientation
    ? { image_config: { aspect_ratio: opts.orientation === 'horizontal' ? '16:9' : '9:16' } }
    : {}
  const refs = (opts.referenceDataUrls || []).filter(Boolean)
  const content: ChatMessage['content'] = refs.length
    ? [
        { type: 'text', text: opts.prompt },
        ...refs.map((url) => ({ type: 'image_url' as const, image_url: { url } })),
      ]
    : opts.prompt
  let body: Awaited<ReturnType<typeof callOpenRouter>>
  try {
    body = await callOpenRouter({
      model,
      modalities: ['image', 'text'],
      ...extra,
      messages: [{ role: 'user', content }] satisfies ChatMessage[],
    })
  } catch (err) {
    console.warn(`image_gen ${model} falló:`, err instanceof Error ? err.message : err)
    return null
  }

  const image = body.choices?.[0]?.message?.images?.[0]
  const url = image?.image_url?.url || image?.url || ''
  if (!url) return null

  if (url.startsWith('data:')) {
    const match = /^data:([^;]+);base64,(.+)$/s.exec(url)
    if (!match) return null
    return { bytes: Buffer.from(match[2]!, 'base64'), contentType: match[1]! }
  }
  try {
    const res = await fetch(url, { signal: jobFetchSignal(45_000) })
    if (!res.ok) return null
    return {
      bytes: Buffer.from(await res.arrayBuffer()),
      contentType: res.headers.get('content-type') || 'image/png',
    }
  } catch {
    return null
  }
}

export type GeneratedVideo = { bytes: Buffer; contentType: string }

export type VideoGenResult =
  | { ok: true; bytes: Buffer; contentType: string }
  | { ok: false; error: string }

type OpenRouterVideoJob = {
  id?: string
  status?: string
  error?: string | { message?: string }
  video_url?: string
  url?: string
  signed_url?: string
  unsigned_urls?: string[]
  output?: { url?: string }
  result?: { video_url?: string; url?: string }
  data?: { id?: string; unsigned_urls?: string[]; url?: string }
}

function firstUrl(...candidates: unknown[]) {
  for (const value of candidates) {
    if (typeof value === 'string' && value.trim()) return value.trim()
    if (Array.isArray(value)) {
      const hit = value.find((row) => typeof row === 'string' && row.trim())
      if (typeof hit === 'string') return hit.trim()
    }
  }
  return ''
}

/** OpenRouter entrega el mp4 en `unsigned_urls` o en /videos/{id}/content. */
function videoUrlFromJob(job: OpenRouterVideoJob) {
  const fromList = firstUrl(
    job.unsigned_urls,
    job.data?.unsigned_urls,
    job.video_url,
    job.signed_url,
    job.url,
    job.output?.url,
    job.result?.video_url,
    job.result?.url,
    job.data?.url,
  )
  if (fromList) return fromList
  const id = job.id || job.data?.id
  if (id) return `https://openrouter.ai/api/v1/videos/${id}/content?index=0`
  return ''
}

function durationForModel(model: string, sec?: number) {
  return snapClipSec(model, sec)
}

/**
 * Image→video vía OpenRouter `/api/v1/videos`.
 * El caller decide el fallback; no tragamos el error en silencio.
 */
export async function generateVideo(opts: {
  prompt: string
  model: string
  orientation: 'horizontal' | 'vertical'
  /** data URL o https de la imagen de arranque */
  firstFrameDataUrl?: string
  /** first_frame = image-to-video. reference = Seedance input_references (caras IA). */
  imageRole?: 'first_frame' | 'reference'
  durationSec?: number
  pollMs?: number
  timeoutMs?: number
}): Promise<VideoGenResult> {
  const key = process.env.OPENROUTER_API_KEY
  if (!key) return { ok: false, error: 'Falta OPENROUTER_API_KEY' }

  const aspect_ratio = opts.orientation === 'vertical' ? '9:16' : '16:9'
  const { w, h } = canvasSize(opts.orientation)
  const duration = durationForModel(opts.model, opts.durationSec)
  const body: Record<string, unknown> = {
    model: opts.model,
    prompt: opts.prompt,
    aspect_ratio,
    size: `${w}x${h}`,
    resolution: '720p',
    duration,
    generate_audio: false,
  }
  if (opts.firstFrameDataUrl) {
    if (opts.imageRole === 'reference') {
      body.input_references = [
        {
          type: 'image_url',
          image_url: { url: opts.firstFrameDataUrl },
        },
      ]
    } else {
      body.frame_images = [
        {
          type: 'image_url',
          image_url: { url: opts.firstFrameDataUrl },
          frame_type: 'first_frame',
        },
      ]
    }
  }

  let submit: Response
  try {
    submit = await fetch('https://openrouter.ai/api/v1/videos', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(body),
      signal: jobFetchSignal(120_000),
    })
  } catch (err) {
    if (jobRunSignal()?.aborted) throw new Error('Producción detenida')
    const error = err instanceof Error ? err.message : String(err)
    console.warn('video_gen submit falló:', error)
    return { ok: false, error }
  }
  if (!submit.ok) {
    const detail = (await submit.text()).slice(0, 280)
    console.warn(`video_gen submit ${submit.status}: ${detail}`)
    return { ok: false, error: `OpenRouter ${submit.status}: ${detail}` }
  }
  const submitted = (await submit.json()) as {
    id?: string
    polling_url?: string
    status?: string
  }
  const pollPath =
    submitted.polling_url ||
    (submitted.id ? `/api/v1/videos/${submitted.id}` : '')
  if (!pollPath) {
    console.warn('video_gen sin polling_url')
    return { ok: false, error: 'OpenRouter no devolvió polling_url' }
  }
  const pollUrl = pollPath.startsWith('http')
    ? pollPath
    : `https://openrouter.ai${pollPath.startsWith('/') ? '' : '/'}${pollPath}`

  const timeoutMs = opts.timeoutMs ?? 6 * 60_000
  const pollMs = opts.pollMs ?? 4_000
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (jobRunSignal()?.aborted) throw new Error('Producción detenida')
    await new Promise((r) => setTimeout(r, pollMs))
    if (jobRunSignal()?.aborted) throw new Error('Producción detenida')
    let res: Response
    try {
      res = await fetch(pollUrl, { headers: headers(), signal: jobFetchSignal(30_000) })
    } catch (err) {
      console.warn('video_gen poll falló:', err instanceof Error ? err.message : err)
      continue
    }
    if (!res.ok) {
      console.warn(`video_gen poll ${res.status}`)
      continue
    }
    const job = (await res.json()) as OpenRouterVideoJob
    const status = String(job.status || '').toLowerCase()
    if (status === 'failed' || status === 'error' || status === 'cancelled' || status === 'expired') {
      const detail = typeof job.error === 'string' ? job.error : job.error?.message || status
      console.warn('video_gen failed:', detail)
      return { ok: false, error: String(detail) }
    }
    if (status === 'completed' || status === 'succeeded' || status === 'ready' || status === 'success') {
      const url = videoUrlFromJob(job)
      if (!url) {
        console.warn('video_gen completed sin URL · keys=', Object.keys(job).join(','))
        return { ok: false, error: `Job completed sin URL de video · keys=${Object.keys(job).join(',')}` }
      }
      try {
        const videoRes = await fetch(url, {
          headers: url.includes('openrouter.ai') ? headers() : undefined,
          signal: jobFetchSignal(120_000),
        })
        if (!videoRes.ok) {
          return { ok: false, error: `Download del clip ${videoRes.status}` }
        }
        return {
          ok: true,
          bytes: Buffer.from(await videoRes.arrayBuffer()),
          contentType: videoRes.headers.get('content-type') || 'video/mp4',
        }
      } catch (err) {
        const error = err instanceof Error ? err.message : String(err)
        console.warn('video_gen download falló:', error)
        return { ok: false, error }
      }
    }
  }
  console.warn('video_gen timeout')
  return { ok: false, error: 'Timeout esperando el clip (6 min)' }
}

/**
 * HeyGen Avatar IV: la foto habla el audio que le pasamos (ElevenLabs).
 * La duración del clip sigue a esa pista.
 */
export async function generateTalkingAvatar(opts: {
  imageDataUrl: string
  audioDataUrl: string
  prompt: string
  orientation: 'horizontal' | 'vertical'
  durationSec: number
}): Promise<VideoGenResult> {
  const key = process.env.OPENROUTER_API_KEY
  if (!key) return { ok: false, error: 'Falta OPENROUTER_API_KEY' }
  const aspect_ratio = opts.orientation === 'vertical' ? '9:16' : '16:9'
  const duration = Math.min(30, Math.max(2, Math.ceil(opts.durationSec)))
  const body: Record<string, unknown> = {
    model: 'heygen/avatar-iv',
    prompt: opts.prompt,
    aspect_ratio,
    resolution: '720p',
    duration,
    generate_audio: false,
    frame_images: [
      {
        type: 'image_url',
        image_url: { url: opts.imageDataUrl },
        frame_type: 'first_frame',
      },
    ],
    input_references: [
      { type: 'image_url', image_url: { url: opts.imageDataUrl } },
      { type: 'audio_url', audio_url: { url: opts.audioDataUrl } },
    ],
    provider: {
      heygen: {
        audio_url: opts.audioDataUrl,
        expressiveness: 'medium',
        motion_prompt: 'subtle head movement, natural blinks, speaking to camera',
      },
    },
  }
  let submit: Response
  try {
    submit = await fetch('https://openrouter.ai/api/v1/videos', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(body),
      signal: jobFetchSignal(120_000),
    })
  } catch (err) {
    if (jobRunSignal()?.aborted) throw new Error('Producción detenida')
    const error = err instanceof Error ? err.message : String(err)
    return { ok: false, error }
  }
  if (!submit.ok) {
    const detail = (await submit.text()).slice(0, 280)
    return { ok: false, error: `OpenRouter ${submit.status}: ${detail}` }
  }
  const submitted = (await submit.json()) as { id?: string; polling_url?: string }
  const pollPath = submitted.polling_url || (submitted.id ? `/api/v1/videos/${submitted.id}` : '')
  if (!pollPath) return { ok: false, error: 'OpenRouter no devolvió polling_url' }
  const pollUrl = pollPath.startsWith('http')
    ? pollPath
    : `https://openrouter.ai${pollPath.startsWith('/') ? '' : '/'}${pollPath}`
  const timeoutMs = 8 * 60_000
  const started = Date.now()
  while (Date.now() - started < timeoutMs) {
    if (jobRunSignal()?.aborted) throw new Error('Producción detenida')
    await new Promise((r) => setTimeout(r, 4_000))
    let res: Response
    try {
      res = await fetch(pollUrl, { headers: headers(), signal: jobFetchSignal(30_000) })
    } catch {
      continue
    }
    if (!res.ok) continue
    const job = (await res.json()) as OpenRouterVideoJob
    const status = String(job.status || '').toLowerCase()
    if (status === 'failed' || status === 'error' || status === 'cancelled' || status === 'expired') {
      const detail = typeof job.error === 'string' ? job.error : job.error?.message || status
      return { ok: false, error: String(detail) }
    }
    if (status === 'completed' || status === 'succeeded' || status === 'ready' || status === 'success') {
      const url = videoUrlFromJob(job)
      if (!url) return { ok: false, error: 'Avatar listo sin URL de video' }
      const videoRes = await fetch(url, {
        headers: url.includes('openrouter.ai') ? headers() : undefined,
        signal: jobFetchSignal(120_000),
      })
      if (!videoRes.ok) return { ok: false, error: `Download del avatar ${videoRes.status}` }
      return {
        ok: true,
        bytes: Buffer.from(await videoRes.arrayBuffer()),
        contentType: videoRes.headers.get('content-type') || 'video/mp4',
      }
    }
  }
  return { ok: false, error: 'Timeout esperando el avatar (8 min)' }
}

export type VideoGenErrorKind = 'sensitive_image' | 'rate_limit' | 'transient' | 'other'

export function videoGenErrorKind(error: string): VideoGenErrorKind {
  const e = error.toLowerCase()
  if (
    e.includes('inputimagesensitive') ||
    e.includes('outputvideosensitive') ||
    e.includes('sensitivecontent') ||
    e.includes('privacyinformation') ||
    e.includes('privacy information')
  ) {
    return 'sensitive_image'
  }
  if (e.includes('429') || e.includes('rate limit') || e.includes('rate_limit')) return 'rate_limit'
  if (
    e.includes('timeout') ||
    e.includes(' 500:') ||
    e.includes(' 502:') ||
    e.includes(' 503:') ||
    e.includes(' 529:') ||
    e.includes('network') ||
    e.includes('fetch failed')
  ) {
    return 'transient'
  }
  return 'other'
}

export function summarizeVideoGenError(error: string) {
  switch (videoGenErrorKind(error)) {
    case 'sensitive_image':
      return 'Filtro de privacidad de Seedance sobre el fotograma (caras fotorrealistas, aunque sean IA).'
    case 'rate_limit':
      return 'Límite de tasa de OpenRouter. Reintento.'
    case 'transient':
      return 'Error transitorio del proveedor de video. Reintento.'
    default:
      return error.replace(/\s+/g, ' ').slice(0, 160)
  }
}
