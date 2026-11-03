import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deleteCustomLook, renameCustomLook } from '@agc/shared'

function fakePb(rows: Record<string, { id: string; account: string; name: string }>) {
  return {
    collection: () => ({
      getOne: async (id: string) => {
        if (!rows[id]) throw new Error('no existe')
        return rows[id]
      },
      update: async (id: string, patch: { name: string }) => Object.assign(rows[id]!, patch),
      delete: async (id: string) => void delete rows[id],
    }),
  } as never
}

test('renombra un look propio y recorta el nombre', async () => {
  const rows = { a: { id: 'a', account: 'acc1', name: 'viejo' } }
  const result = await renameCustomLook(fakePb(rows), 'acc1', 'a', `  ${'x'.repeat(80)}  `)
  assert.equal(result.name.length, 60)
  assert.equal(rows.a.name.length, 60)
})

test('un nombre vacío se rechaza sin tocar el look', async () => {
  const rows = { a: { id: 'a', account: 'acc1', name: 'viejo' } }
  await assert.rejects(() => renameCustomLook(fakePb(rows), 'acc1', 'a', '   '), /vacío/)
  assert.equal(rows.a.name, 'viejo')
})

test('no se puede renombrar ni borrar el look de otra cuenta', async () => {
  const rows = { a: { id: 'a', account: 'acc2', name: 'ajeno' } }
  await assert.rejects(() => renameCustomLook(fakePb(rows), 'acc1', 'a', 'mío'), /no es de esta cuenta/)
  await assert.rejects(() => deleteCustomLook(fakePb(rows), 'acc1', 'a'), /no es de esta cuenta/)
  assert.ok(rows.a)
})

test('borra el look propio', async () => {
  const rows: Record<string, { id: string; account: string; name: string }> = { a: { id: 'a', account: 'acc1', name: 'x' } }
  await deleteCustomLook(fakePb(rows), 'acc1', 'a')
  assert.equal(rows.a, undefined)
})
