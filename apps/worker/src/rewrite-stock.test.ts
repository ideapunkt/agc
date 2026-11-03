import assert from 'node:assert/strict'
import { test } from 'node:test'
import { normalizeStockRewrite } from './pipeline/script.js'

const current = { narration: 'Antes', visualQuery: 'apartment keys hand', onScreenTitle: 'Llaves' }

test('reescritura de stock: acepta narración nueva y limpia la búsqueda', () => {
  const out = normalizeStockRewrite({ narration: ' Ahora ', visualQuery: 'family signing contract', onScreenTitle: 'Firma' }, current)
  assert.equal(out?.narration, 'Ahora')
  assert.equal(out?.visualQuery, 'family signing contract')
  assert.equal(out?.onScreenTitle, 'Firma')
})

test('reescritura de stock: sin narración se descarta; búsqueda vacía conserva la anterior', () => {
  assert.equal(normalizeStockRewrite({ narration: '  ' }, current), null)
  assert.equal(normalizeStockRewrite(undefined, current), null)
  const out = normalizeStockRewrite({ narration: 'Hola', visualQuery: '', onScreenTitle: '' }, current)
  assert.equal(out?.visualQuery, 'apartment keys hand')
  assert.equal(out?.onScreenTitle, 'Llaves')
})
