import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { resolveVoiceId } from '@agc/shared'
import { jobFetchSignal } from './common.js'

const exec = promisify(execFile)

export type CaptionWord = { text: string; startMs: number; endMs: number }

/** Una línea de subtítulo; `words` trae el tiempo de cada palabra para resaltar la activa. */
export type Caption = CaptionWord & { words?: CaptionWord[] }

export type TtsResult = {
  audioPath: string
  durationSec: number
  captions: Caption[]
  characters: number
}

export async function synthesizeScene(opts: {
  text: string
  destDir: string
  index: number
  voiceId?: string
}): Promise<TtsResult> {
  const key = process.env.ELEVENLABS_API_KEY
  if (!key) throw new Error('Falta ELEVENLABS_API_KEY')
  const voice = resolveVoiceId(opts.voiceId)
  const model = process.env.ELEVENLABS_MODEL_ID || 'eleven_multilingual_v2'

  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}/with-timestamps`, {
    method: 'POST',
    headers: {
      'xi-api-key': key,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      text: opts.text,
      model_id: model,
      voice_settings: {
        stability: 0.32,
        similarity_boost: 0.78,
        style: 0.45,
        use_speaker_boost: true,
      },
    }),
    signal: jobFetchSignal(120_000),
  })
  if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${(await res.text()).slice(0, 400)}`)
  const body = (await res.json()) as {
    audio_base64?: string
    alignment?: {
      characters?: string[]
      character_start_times_seconds?: number[]
      character_end_times_seconds?: number[]
    }
  }
  if (!body.audio_base64) throw new Error('ElevenLabs no devolvió audio')
  const audioPath = join(opts.destDir, `scene-${opts.index}.mp3`)
  await writeFile(audioPath, Buffer.from(body.audio_base64, 'base64'))
  const durationSec = await probeDuration(audioPath)
  const captions = groupCaptions(wordsFromAlignment(body.alignment))
  return { audioPath, durationSec, captions, characters: opts.text.length }
}

async function probeDuration(path: string): Promise<number> {
  const ffprobe = process.env.FFPROBE_PATH || 'ffprobe'
  const { stdout } = await exec(
    ffprobe,
    [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      path,
    ],
    { timeout: 15_000 },
  )
  const n = Number(stdout.trim())
  if (!Number.isFinite(n) || n <= 0) throw new Error(`ffprobe no midió ${path}`)
  return n
}

function wordsFromAlignment(alignment?: {
  characters?: string[]
  character_start_times_seconds?: number[]
  character_end_times_seconds?: number[]
}): CaptionWord[] {
  const chars = alignment?.characters ?? []
  const starts = alignment?.character_start_times_seconds ?? []
  const ends = alignment?.character_end_times_seconds ?? []
  const captions: CaptionWord[] = []
  let word = ''
  let start = 0
  let end = 0
  const flush = () => {
    const text = word.trim()
    if (!text) return
    captions.push({ text, startMs: Math.round(start * 1000), endMs: Math.round(end * 1000) })
    word = ''
  }
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i] ?? ''
    if (!word) start = starts[i] ?? 0
    if (/\s/.test(ch)) {
      flush()
    } else {
      word += ch
      end = ends[i] ?? start
    }
  }
  flush()
  return captions
}

export function groupCaptions(words: CaptionWord[], maxWords = 8): Caption[] {
  if (words.length === 0) return []
  const groups: Caption[] = []
  for (let i = 0; i < words.length; i += maxWords) {
    const chunk = words.slice(i, i + maxWords)
    groups.push({
      text: chunk.map((w) => w.text).join(' '),
      startMs: chunk[0]!.startMs,
      endMs: chunk[chunk.length - 1]!.endMs,
      words: chunk,
    })
  }
  return groups
}

export function captionsToSrt(scenes: { captions: Caption[]; offsetSec: number }[]): string {
  let i = 1
  const lines: string[] = []
  for (const scene of scenes) {
    for (const cue of scene.captions) {
      const start = scene.offsetSec + cue.startMs / 1000
      const end = scene.offsetSec + cue.endMs / 1000
      lines.push(`${i++}`, `${fmt(start)} --> ${fmt(end)}`, cue.text, '')
    }
  }
  return lines.join('\n')
}

function fmt(sec: number) {
  const ms = Math.max(0, Math.round(sec * 1000))
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  const milli = ms % 1000
  return `${pad(h, 2)}:${pad(m, 2)}:${pad(s, 2)},${pad(milli, 3)}`
}

function pad(n: number, w: number) {
  return String(n).padStart(w, '0')
}
