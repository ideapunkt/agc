/**
 * 005 — Catálogo de logos por tenant. El logo se elige por video.
 */
import { text, file, relation } from '../src/helpers.js'

const LOGO_MIMES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']

export async function up(ctx) {
  await ctx.createCollection({
    name: 'brand_logos',
    fields: [
      relation('user', 'users', { required: true, cascadeDelete: true }),
      text('key', { required: true, min: 1, max: 24, presentable: true, pattern: '^[a-z0-9_-]+$' }),
      text('label', { required: true, max: 80, presentable: true }),
      file('file', { required: true, mimeTypes: LOGO_MIMES, maxSize: 2_097_152 }),
    ],
    indexes: [
      'CREATE UNIQUE INDEX `idx_brand_logos_user_key` ON `brand_logos` (`user`, `key`)',
      'CREATE INDEX `idx_brand_logos_user` ON `brand_logos` (`user`)',
    ],
  })

  await ctx.updateCollection('videos', {
    fields: [text('logo_key', { max: 24 })],
  })
}

export async function down(ctx) {
  await ctx.updateCollection('videos', { removeFields: ['logo_key'] })
  await ctx.deleteCollection('brand_logos', { ifExists: true })
}
