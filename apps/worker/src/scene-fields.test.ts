import assert from 'node:assert/strict'
import { test } from 'node:test'
import { applyFieldText, fieldText, SCENE_FIELDS, SCENE_TYPE_CATALOG, type SceneField } from '@agc/shared'

const field = (type: 'chart' | 'timeline' | 'compare' | 'stat' | 'progress' | 'list', path: string): SceneField =>
  SCENE_FIELDS[type]!.find((f) => f.path === path)!

test('todo tipo gráfico implementado sin media obligatoria tiene campos de editor', () => {
  for (const row of SCENE_TYPE_CATALOG) {
    if (!row.implemented || row.media === 'required') continue
    assert.ok(SCENE_FIELDS[row.key]?.length, row.key)
  }
})

test('las barras de una gráfica van y vuelven como «etiqueta: valor»', () => {
  const f = field('chart', 'items')
  const data = applyFieldText(f, { heading: 'Zonas', bg: 'a.jpg' }, 'Centro: 8\nCosta: 12,5\nNorte')
  assert.deepEqual(data.items, [
    { label: 'Centro', value: 8 },
    { label: 'Costa', value: 12.5 },
    { label: 'Norte', value: 0 },
  ])
  assert.equal(data.bg, 'a.jpg')
  assert.equal(fieldText(f, { items: [{ label: 'Centro', value: 8 }] }), 'Centro: 8')
})

test('las etapas de una línea de tiempo admiten texto tras la barra', () => {
  const f = field('timeline', 'steps')
  const data = applyFieldText(f, {}, 'Visita | Con el agente\nOferta')
  assert.deepEqual(data.steps, [{ label: 'Visita', text: 'Con el agente' }, { label: 'Oferta' }])
  assert.equal(fieldText(f, data), 'Visita | Con el agente\nOferta')
})

test('los campos anidados de compare conservan el otro lado', () => {
  const f = field('compare', 'left.points')
  const data = applyFieldText(f, { left: { title: 'Comprar' }, right: { title: 'Alquilar' } }, 'Cuota fija\nPatrimonio')
  assert.deepEqual(data.left, { title: 'Comprar', points: ['Cuota fija', 'Patrimonio'] })
  assert.deepEqual(data.right, { title: 'Alquilar' })
})

test('cifra numérica se guarda como número, texto libre como texto; vacío quita el campo', () => {
  const f = field('stat', 'value')
  assert.equal(applyFieldText(f, {}, '18400').value, 18400)
  assert.equal(applyFieldText(f, {}, '3,5').value, 3.5)
  assert.equal(applyFieldText(f, {}, 'Más de 200').value, 'Más de 200')
  assert.equal('value' in applyFieldText(f, { value: 5 }, ''), false)
  assert.equal(applyFieldText(field('progress', 'value'), {}, 'abc').value, undefined)
})

test('lista: ignora líneas vacías y espacios', () => {
  const data = applyFieldText(field('list', 'items'), {}, ' uno \n\n dos ')
  assert.deepEqual(data.items, ['uno', 'dos'])
})

test('estimateVisualMode: voz y render crecen con la duración y solo el stock descarga clips', async () => {
  const { estimateVisualMode } = await import('@agc/shared')
  const motion = estimateVisualMode('motion', 60, 8)
  assert.equal(motion.voiceChars, 900)
  assert.equal(motion.stockClips, null)
  const stock = estimateVisualMode('motion_stock', 60, 8)
  assert.deepEqual(stock.stockClips, [8, 16])
  assert.ok(stock.renderMinutes >= motion.renderMinutes)
  assert.ok(estimateVisualMode('motion', 240, 30).renderMinutes > motion.renderMinutes)
})
