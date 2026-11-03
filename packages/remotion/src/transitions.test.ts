import assert from 'node:assert/strict'
import { test } from 'node:test'
import { enterStyle, isOverlapTransition, pairTransition, tailStyle } from './transitions'

test('las transiciones nuevas se solapan con la escena anterior', () => {
  for (const kind of ['flip', 'clock', 'iris'] as const) assert.equal(isOverlapTransition(kind), true)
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
