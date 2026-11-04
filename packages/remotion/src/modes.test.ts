import assert from 'node:assert/strict'
import { test } from 'node:test'
import { backgroundAt, modeAt, normalizeSegments, rectAt, TRANSITION_FRAMES, type ModeSegment } from './compositions/modes'

const segs: ModeSegment[] = [
  { startFrame: 0, endFrame: 48, mode: 'full' },
  { startFrame: 48, endFrame: 120, mode: 'window', background: 'dark' },
  { startFrame: 120, endFrame: 200, mode: 'graphic', background: 'light' },
]

test('el modo activo y su transición siguen los segmentos', () => {
  assert.equal(modeAt(segs, 10).current.mode, 'full')
  const mid = modeAt(segs, 48 + TRANSITION_FRAMES / 2)
  assert.equal(mid.current.mode, 'window')
  assert.equal(mid.previous?.mode, 'full')
  assert.equal(mid.progress, 0.5)
  assert.equal(modeAt(segs, 100).previous, undefined)
  assert.equal(modeAt([], 5).current.mode, 'full')
})

test('la ventana pasa de pantalla completa a ventana y se cierra en graphic', () => {
  assert.deepEqual(rectAt(segs, 10, true), { top: 0, height: 1, side: 0, radius: 0 })
  const mid = rectAt(segs, 53, true)
  assert.ok(mid.top > 0 && mid.top < 0.5 && mid.height < 1 && mid.height > 0.5)
  assert.equal(rectAt(segs, 100, true).top, 0.5)
  assert.equal(rectAt(segs, 150, true).height, 0)
  // En horizontal la ventana es más ancha que alta.
  assert.ok(rectAt(segs, 100, false).side > 0.1)
})

test('el fondo cambia de color a mitad de la transición', () => {
  assert.equal(backgroundAt(segs, 100), 'dark')
  assert.equal(backgroundAt(segs, 150), 'light')
  assert.equal(backgroundAt(segs, 121), 'dark')
  assert.equal(backgroundAt(segs, 126), 'light')
})

test('normalizeSegments ordena, recorta y quita solapes y modos inválidos', () => {
  const out = normalizeSegments(
    [
      { startFrame: 100, endFrame: 400, mode: 'window' },
      { startFrame: 0, endFrame: 120, mode: 'full' },
      { startFrame: 10, endFrame: 20, mode: 'raro' as never },
    ],
    300,
  )
  assert.deepEqual(out.map((s) => [s.mode, s.startFrame, s.endFrame]), [['full', 0, 120], ['window', 120, 300]])
  assert.deepEqual(normalizeSegments(undefined, 100), [])
})

test('los subtítulos cambian de sitio y de tinta según el modo', async () => {
  const { captionStyleFor } = await import('./compositions/modes')
  assert.deepEqual(captionStyleFor('full', 'light'), { placement: 'bottom', sizeScale: 1 })
  const windowLight = captionStyleFor('window', 'light')
  assert.equal(windowLight.placement, 'top')
  const windowDark = captionStyleFor('window', 'dark')
  assert.notEqual(windowLight.ink, windowDark.ink)
  const graphic = captionStyleFor('graphic', 'dark')
  assert.equal(graphic.placement, 'center')
  assert.ok(graphic.sizeScale > 1)
})
