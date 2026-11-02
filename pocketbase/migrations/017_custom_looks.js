/**
 * 017 — Looks propios por cuenta: el tema (paleta, tipografía, tarjetas) que la IA
 * extrajo de una imagen de referencia se guarda para reutilizarlo en otros videos.
 */
import { json, relation, text } from '../src/helpers.js'

export async function up(ctx) {
  await ctx.createCollection({
    name: 'custom_looks',
    fields: [
      relation('account', 'accounts', { required: true, cascadeDelete: true }),
      relation('user', 'users', { required: true, cascadeDelete: false }),
      text('name', { required: true, max: 60, presentable: true }),
      json('theme', { required: true, maxSize: 20000 }),
    ],
    indexes: ['CREATE INDEX `idx_custom_looks_account` ON `custom_looks` (`account`)'],
  })
}

export async function down(ctx) {
  await ctx.deleteCollection('custom_looks', { ifExists: true })
}
