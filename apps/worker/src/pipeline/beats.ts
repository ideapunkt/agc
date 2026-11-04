import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)

const HOP = 512
const FRAME = 1024
const MIN_BPM = 70
const MAX_BPM = 170

export type BeatGrid = {
  /** Tiempo de cada pulso, en segundos desde el inicio de la pista. */
  beats: number[]
  bpm: number
  durationSec: number
}

/** Fuerza de ataque por salto: salto positivo de la energía en escala logarítmica. */
function onsetEnvelope(samples: Float32Array): Float32Array {
  const count = Math.max(0, Math.floor((samples.length - FRAME) / HOP))
  const energy = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    let sum = 0
    for (let j = 0; j < FRAME; j++) {
      const v = samples[i * HOP + j]!
      sum += v * v
    }
    energy[i] = Math.log(1e-6 + sum / FRAME)
  }
  const env = new Float32Array(count)
  for (let i = 1; i < count; i++) env[i] = Math.max(0, energy[i]! - energy[i - 1]!)
  return env
}

/**
 * Pulso regular de una pista: tempo por autocorrelación del envolvente de ataques (entre 70 y 170 bpm) y
 * fase que mejor encaja con los ataques. Una rejilla regular es más fiable que picos sueltos en música con
 * percusión irregular; si la pista no tiene un pulso claro, devuelve lista vacía y no se ajusta nada.
 */
export function detectBeats(samples: Float32Array, sampleRate: number): BeatGrid {
  const durationSec = samples.length / sampleRate
  const empty: BeatGrid = { beats: [], bpm: 0, durationSec }
  const env = onsetEnvelope(samples)
  if (env.length < 64) return empty
  const hopSec = HOP / sampleRate
  const minLag = Math.floor(60 / MAX_BPM / hopSec)
  const maxLag = Math.ceil(60 / MIN_BPM / hopSec)
  const mean = env.reduce((a, b) => a + b, 0) / env.length
  const scores = new Float64Array(maxLag + 2)
  let bestLag = 0
  let bestScore = 0
  let total = 0
  for (let lag = Math.max(1, minLag - 1); lag <= maxLag + 1; lag++) {
    let score = 0
    for (let i = lag; i < env.length; i++) score += (env[i]! - mean) * (env[i - lag]! - mean)
    score /= env.length - lag
    scores[lag] = score
    if (lag < minLag || lag > maxLag) continue
    total += Math.abs(score)
    if (score > bestScore) {
      bestScore = score
      bestLag = lag
    }
  }
  const average = total / (maxLag - minLag + 1)
  // Sin un pico claro frente al resto de tempos, no hay pulso fiable.
  if (!bestLag || bestScore < average * 2) return empty
  // Afinado: el tempo real no cae en un número entero de saltos. Se prueban periodos cercanos al grueso
  // (±4 %, pasos de 0,1 %) y para cada uno la fase que más ataques acumula; gana el que más suma.
  const coarse = bestLag * hopSec
  const near = (pos: number) => {
    const i = Math.round(pos / hopSec)
    return Math.max(env[Math.max(0, i - 1)]!, env[Math.min(env.length - 1, i)]!, env[Math.min(env.length - 1, i + 1)]!)
  }
  let periodSec = coarse
  let bestOffset = 0
  let bestFit = -1
  for (let k = -40; k <= 40; k++) {
    const period = coarse * (1 + k / 1000)
    for (let offset = 0; offset < period; offset += hopSec / 2) {
      let fit = 0
      for (let t = offset; t < durationSec; t += period) fit += near(t)
      fit /= Math.floor(durationSec / period) + 1
      if (fit > bestFit) {
        bestFit = fit
        bestOffset = offset
        periodSec = period
      }
    }
  }
  // Ataques que apenas destacan del fondo (ruido, música sin percusión): no hay rejilla fiable.
  if (bestFit < mean * 6) return empty
  // El ataque se nota en el salto cuya ventana (FRAME) ya contiene el golpe: su centro es el instante real.
  const latency = FRAME / sampleRate
  const beats: number[] = []
  for (let t = bestOffset + latency; t < durationSec; t += periodSec) beats.push(Number(t.toFixed(3)))
  return { beats, bpm: Math.round(60 / periodSec), durationSec }
}

/** Analiza un archivo de música (hasta 4 minutos) con ffmpeg; sin pulso claro o si algo falla, rejilla vacía. */
export async function analyzeBeats(path: string): Promise<BeatGrid> {
  const rate = 11025
  try {
    const { stdout } = await run(
      process.env.FFMPEG_PATH || 'ffmpeg',
      ['-v', 'error', '-t', '240', '-i', path, '-ac', '1', '-ar', String(rate), '-f', 'f32le', '-'],
      { encoding: 'buffer', maxBuffer: 256 * 1024 * 1024, timeout: 60_000 },
    )
    const bytes = stdout as unknown as Buffer
    const samples = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length - (bytes.length % 4)))
    return detectBeats(samples, rate)
  } catch {
    return { beats: [], bpm: 0, durationSec: 0 }
  }
}

/**
 * Pulsos de la música en fotogramas locales de cada escena. La música se repite en bucle durante el
 * video, así que la rejilla se repite cada `durationSec`. `starts` son los fotogramas de inicio de cada
 * escena en la composición (incluida la intro de marca, si hay).
 */
export function beatFramesForScenes(
  grid: BeatGrid,
  fps: number,
  scenes: { startFrame: number; durationInFrames: number }[],
): number[][] {
  if (!grid.beats.length || !(grid.durationSec > 0)) return scenes.map(() => [])
  const loopFrames = grid.durationSec * fps
  return scenes.map(({ startFrame, durationInFrames }) => {
    const out: number[] = []
    const firstLoop = Math.floor(startFrame / loopFrames)
    const lastLoop = Math.floor((startFrame + durationInFrames) / loopFrames)
    for (let loop = firstLoop; loop <= lastLoop; loop++) {
      for (const beat of grid.beats) {
        const local = Math.round(loop * loopFrames + beat * fps) - startFrame
        if (local >= 0 && local < durationInFrames) out.push(local)
      }
    }
    return out
  })
}
