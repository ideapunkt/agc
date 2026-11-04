import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cleanRecordingDraft, normalizeSegmentSpecs, recordingDraftSchema, segmentsToFrames } from '@agc/shared'

test('los tramos se recortan, se ordenan y no se solapan', () => {
  const out = normalizeSegmentSpecs(
    [
      { startSec: 20, endSec: 40, mode: 'graphic' },
      { startSec: 2, endSec: 8, mode: 'window', background: 'dark' },
      { startSec: 6, endSec: 12, mode: 'graphic' },
      { startSec: 50, endSec: 90, mode: 'window' },
      { startSec: 9, endSec: 9.4, mode: 'window' },
      { startSec: 1, endSec: 3, mode: 'nope' },
    ],
    30,
  )
  assert.deepEqual(out.map((s) => [s.startSec, s.endSec, s.mode]), [
    [2, 8, 'window'],
    [8, 12, 'graphic'],
    [20, 30, 'graphic'],
  ])
  assert.equal(out[0]!.background, 'dark')
  assert.equal(out[1]!.background, 'light')
  assert.deepEqual(normalizeSegmentSpecs('x', 30), [])
})

test('los tramos pasan a fotogramas', () => {
  assert.deepEqual(segmentsToFrames([{ startSec: 1, endSec: 2.5, mode: 'window', background: 'dark' }], 24), [
    { startFrame: 24, endFrame: 60, mode: 'window', background: 'dark' },
  ])
})

test('el borrador de una grabación se limpia al largo real del video', () => {
  const draft = recordingDraftSchema.parse({
    durationSec: 20,
    overlays: [
      { startSec: 1, endSec: 4, type: 'stat', data: { value: 10 }, anchor: 'top' },
      { startSec: 30, endSec: 35, type: 'stat', data: { value: 5 } },
    ],
    segments: [{ startSec: 5, endSec: 60, mode: 'graphic' }],
  })
  const clean = cleanRecordingDraft(draft)
  assert.equal(clean.overlays.length, 1)
  assert.equal(clean.segments[0]!.endSec, 20)
  assert.equal(clean.language, 'es')
})

import { cuesToSrt, wordsToCues } from './pipeline/recording-captions.js'

const w = (text: string, startSec: number, endSec: number) => ({ text, startSec, endSec })

test('las palabras se agrupan en subtítulos por pausa, frase y 7 palabras', () => {
  const cues = wordsToCues(
    [w('Hola', 0, 0.4), w('a', 0.4, 0.5), w('todos.', 0.5, 1), w('Hoy', 1.1, 1.4), w('vamos', 1.4, 1.8), w('a', 3, 3.1), w('ver', 3.1, 3.4)],
    24,
  )
  assert.deepEqual(cues.map((c) => c.text), ['Hola a todos.', 'Hoy vamos', 'a ver'])
  assert.equal(cues[0]!.words[0]!.startFrame, 0)
  assert.equal(cues[0]!.endFrame, 24)
  const long = wordsToCues(Array.from({ length: 15 }, (_, i) => w(`p${i}`, i * 0.3, i * 0.3 + 0.25)), 24)
  assert.deepEqual(long.map((c) => c.words.length), [7, 7, 1])
})

test('las cuñas no se pisan y el SRT lleva tiempos con coma', () => {
  const cues = wordsToCues([w('Uno', 0, 1), w('dos', 0.5, 1.5)], 24)
  for (let i = 1; i < cues.length; i++) assert.ok(cues[i - 1]!.endFrame <= cues[i]!.startFrame)
  const srt = cuesToSrt(wordsToCues([w('Hola', 0, 1.5)], 24), 24)
  assert.match(srt, /^1\n00:00:00,000 --> 00:00:01,500\nHola\n/)
  assert.equal(cuesToSrt([], 24), '')
})
