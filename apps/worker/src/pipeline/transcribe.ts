import type { TranscriptWord } from './plan-overlays.js'

/** Respuesta de ElevenLabs Scribe con tiempos por palabra (`timestamps_granularity=word`). */
type ScribeResponse = {
  language_code?: string
  text?: string
  words?: { text?: string; start?: number; end?: number; type?: string }[]
}

/** Palabras con tiempo a partir de la respuesta de Scribe; ignora espacios y eventos de audio. */
export function parseScribeWords(raw: unknown): { words: TranscriptWord[]; language: string; text: string } {
  const body = (raw && typeof raw === 'object' ? raw : {}) as ScribeResponse
  const words: TranscriptWord[] = []
  for (const row of body.words || []) {
    const text = String(row?.text || '').trim()
    if ((row?.type && row.type !== 'word') || !text) continue
    const startSec = Number(row.start)
    const endSec = Number(row.end)
    if (!Number.isFinite(startSec) || !Number.isFinite(endSec)) continue
    words.push({ text, startSec, endSec: Math.max(startSec, endSec) })
  }
  return { words, language: String(body.language_code || ''), text: String(body.text || '') }
}

/** Transcribe una grabación con ElevenLabs Scribe y devuelve las palabras con su tiempo (9.2). */
export async function transcribeRecording(input: {
  bytes: Uint8Array
  filename: string
  contentType: string
  /** Código ISO (`es`, `en`…); sin él el modelo detecta el idioma. */
  language?: string
  timeoutMs?: number
}) {
  const apiKey = process.env.ELEVENLABS_API_KEY
  if (!apiKey) throw new Error('Falta ELEVENLABS_API_KEY para transcribir la grabación.')
  const form = new FormData()
  form.append('model_id', 'scribe_v1')
  form.append('timestamps_granularity', 'word')
  form.append('tag_audio_events', 'false')
  if (input.language) form.append('language_code', input.language)
  form.append('file', new Blob([input.bytes as unknown as ArrayBuffer], { type: input.contentType }), input.filename)
  const res = await fetch('https://api.elevenlabs.io/v1/speech-to-text', {
    method: 'POST',
    headers: { 'xi-api-key': apiKey },
    body: form,
    signal: AbortSignal.timeout(input.timeoutMs ?? 5 * 60_000),
  })
  if (!res.ok) throw new Error(`ElevenLabs transcripción ${res.status}: ${(await res.text()).slice(0, 200)}`)
  const parsed = parseScribeWords(await res.json())
  if (!parsed.words.length) throw new Error('La transcripción no devolvió palabras (¿la grabación tiene voz?).')
  return parsed
}
