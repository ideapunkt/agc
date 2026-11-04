import assert from 'node:assert/strict'
import { test } from 'node:test'
import { enterStyle, isOverlapTransition, pairTransition, tailStyle } from './transitions'

test('las transiciones nuevas se solapan con la escena anterior', () => {
  for (const kind of ['flip', 'clock', 'iris', 'blinds', 'halftone'] as const) assert.equal(isOverlapTransition(kind), true)
  assert.equal(isOverlapTransition('cut'), false)
  assert.equal(isOverlapTransition('dip'), false)
})

test('sin pool, cada escena entra con la transición base del look', () => {
  const look = { transition: 'wipe' as const }
  assert.deepEqual([1, 2, 3].map((i) => pairTransition(look, i)), ['wipe', 'wipe', 'wipe'])
})

test('con pool, las escenas alternan en orden y vuelven a empezar', () => {
  const look = { transition: 'slide' as const, transitionPool: ['slide', 'iris', 'flip'] as const }
  const kinds = [1, 2, 3, 4, 5].map((i) => pairTransition({ ...look, transitionPool: [...look.transitionPool] }, i))
  assert.deepEqual(kinds, ['slide', 'iris', 'flip', 'slide', 'iris'])
})

test('un look cuya base no se solapa ignora el pool (cut y dip no se mezclan)', () => {
  assert.equal(pairTransition({ transition: 'dip', transitionPool: ['iris'] }, 2), 'dip')
  assert.equal(pairTransition({ transition: 'cut', transitionPool: ['flip'] }, 1), 'cut')
})

test('el pool descarta entradas que no se solapan y la primera escena usa la base', () => {
  const look = { transition: 'wipe' as const, transitionPool: ['cut', 'clock'] as never }
  assert.equal(pairTransition(look, 1), 'clock')
  assert.equal(pairTransition(look, 0), 'wipe')
  assert.equal(pairTransition({ transition: 'wipe', transitionPool: ['cut'] as never }, 1), 'wipe')
})

test('iris crece hasta cubrir y al terminar no deja estilo', () => {
  assert.equal(enterStyle('iris', 0, true).clipPath, 'circle(0.00% at 50% 50%)')
  assert.equal(enterStyle('iris', 0.5, false).clipPath, 'circle(36.00% at 50% 50%)')
  assert.deepEqual(enterStyle('iris', 1, true), {})
})

test('clock abre la máscara cónica en sentido horario', () => {
  const half = enterStyle('clock', 0.5, true)
  assert.match(String(half.maskImage), /#000 180\.00deg, transparent 180\.00deg/)
  assert.equal(half.maskImage, half.WebkitMaskImage)
})

test('flip gira sobre X en vertical y sobre Y en horizontal, y la saliente gira al revés', () => {
  assert.match(String(enterStyle('flip', 0.5, true).transform), /rotateX\(/)
  assert.match(String(enterStyle('flip', 0.5, false).transform), /rotateY\(/)
  const inV = Number(String(enterStyle('flip', 0.25, true).transform).match(/rotateX\((-?[\d.]+)deg/)![1])
  const outV = Number(String(tailStyle('flip', 0.25, true).transform).match(/rotateX\((-?[\d.]+)deg/)![1])
  assert.ok(inV * outV < 0, `entrante ${inV}° y saliente ${outV}° deben girar en sentidos opuestos`)
  assert.equal(Number(tailStyle('flip', 1, false).opacity), 0)
})

test('entre plano de video y escena gráfica se funde, y entre iguales manda el look', () => {
  const look = { transition: 'wipe' as const, transitionPool: ['iris' as const, 'flip' as const] }
  assert.equal(pairTransition(look, 1, { prev: 'footage', next: 'stat' }), 'dissolve')
  assert.equal(pairTransition(look, 1, { prev: undefined, next: 'title' }), 'dissolve')
  assert.equal(pairTransition(look, 1, { prev: 'stat', next: 'chart' }), 'iris')
  assert.equal(pairTransition(look, 1, { prev: 'footage', next: 'footage' }), 'iris')
  assert.equal(pairTransition({ transition: 'cut' }, 1, { prev: 'footage', next: 'stat' }), 'cut')
})

test('persianas abren 8 lamas a la vez, en horizontal o vertical según la orientación', () => {
  const v = enterStyle('blinds', 0.5, true)
  assert.match(String(v.maskImage), /180deg, #000 50\.00%, transparent 50\.00%/)
  assert.equal(v.maskSize, '100% 12.5%')
  const h = enterStyle('blinds', 0.25, false)
  assert.match(String(h.maskImage), /90deg, #000 25\.00%/)
  assert.equal(h.maskSize, '12.5% 100%')
  assert.deepEqual(enterStyle('blinds', 1, true), {})
})

test('puntos de media tinta crecen en celdas cuadradas', () => {
  const v = enterStyle('halftone', 0.4, true)
  assert.match(String(v.maskImage), /circle at 50% 50%, #000 40\.00%/)
  assert.equal(v.maskSize, '16.667% 9.375%')
  assert.equal(enterStyle('halftone', 0.4, false).maskSize, '12.5% 22.222%')
  assert.equal(v.maskImage, v.WebkitMaskImage)
})
