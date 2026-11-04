import assert from 'node:assert/strict'
import { test } from 'node:test'
import { beatFramesForScenes, detectBeats } from './pipeline/beats.js'

const RATE = 11025

/** Pista sintética: un golpe breve y decreciente cada `60 / bpm` s, con ruido de fondo bajo. */
function clicks(bpm: number, seconds: number, offsetSec = 0): Float32Array {
  const out = new Float32Array(Math.floor(seconds * RATE))
  let seed = 7
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.01
  for (let i = 0; i < out.length; i++) out[i] = noise()
  const period = 60 / bpm
  for (let t = offsetSec; t < seconds; t += period) {
    const start = Math.floor(t * RATE)
    for (let j = 0; j < 900 && start + j < out.length; j++) out[start + j]! += Math.sin(j * 0.35) * Math.exp(-j / 220) * 0.9
  }
  return out
}

test('detecta el tempo y la fase de una pista con pulso claro', () => {
  const grid = detectBeats(clicks(120, 16, 0.2), RATE)
  assert.ok(Math.abs(grid.bpm - 120) <= 3, `bpm ${grid.bpm}`)
  // Cada pulso cae cerca de un golpe real (0,2 s + múltiplos de 0,5 s).
  for (const beat of grid.beats.slice(0, 10)) {
    const off = Math.abs(((beat - 0.2) / 0.5) % 1)
    assert.ok(Math.min(off, 1 - off) * 0.5 < 0.07, `pulso ${beat}`)
  }
})

test('ruido sin pulso o pista muy corta no da rejilla', () => {
  let seed = 3
  const noise = new Float32Array(RATE * 12).map(() => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 0.4)
  assert.deepEqual(detectBeats(noise, RATE).beats, [])
  assert.deepEqual(detectBeats(new Float32Array(1000), RATE).beats, [])
})

test('los pulsos se reparten en fotogramas locales y la música se repite en bucle', () => {
  const grid = { beats: [0, 0.5, 1], durationSec: 1.5, bpm: 120 }
  const [a, b] = beatFramesForScenes(grid, 24, [
    { startFrame: 0, durationInFrames: 30 },
    { startFrame: 30, durationInFrames: 40 },
  ])
  assert.deepEqual(a, [0, 12, 24])
  // Bucle de 36 fotogramas: la escena 2 (30–70) solo ve los pulsos del segundo ciclo (36, 48 y 60).
  assert.deepEqual(b, [6, 18, 30])
  assert.deepEqual(beatFramesForScenes({ beats: [], durationSec: 0, bpm: 0 }, 24, [{ startFrame: 0, durationInFrames: 10 }]), [[]])
})
