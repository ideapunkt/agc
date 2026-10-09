/**
 * 015 — Avatares reutilizables: la cara se guarda una vez y otros videos
 * la visten en otro lugar, con otra ropa y otro fondo.
 */
import { file, relation, text } from '../src/helpers.js'

export async function up(ctx) {
  await ctx.createCollection({
    name: 'avatars',
    fields: [
      relation('account', 'accounts', { required: true, cascadeDelete: true }),
      relation('user', 'users', { required: true, cascadeDelete: false }),
      text('name', { required: true, max: 80, presentable: true }),
      text('person', { required: true, max: 2000 }),
      file('file', {
        required: true,
        mimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
        maxSize: 10485760,
      }),
    ],
    indexes: ['CREATE INDEX `idx_avatars_account` ON `avatars` (`account`)'],
  })
}

export async function down(ctx) {
  await ctx.deleteCollection('avatars')
}
