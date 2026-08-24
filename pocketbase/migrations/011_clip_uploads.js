/**
 * 011 — Los clips IA (mp4) se guardan como upload para reabrir sin regenerar
 * las tomas que ya salieron bien.
 */
import { file } from '../src/helpers.js'

const IMAGE_AND_VIDEO = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
]

export async function up(ctx) {
  await ctx.updateCollection('uploads', {
    fields: [
      file('file', {
        required: true,
        mimeTypes: IMAGE_AND_VIDEO,
        maxSize: 83886080,
        thumbs: ['400x400', '1200x1200'],
      }),
    ],
  })
}

export async function down(ctx) {
  await ctx.updateCollection('uploads', {
    fields: [
      file('file', {
        required: true,
        mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
        maxSize: 20971520,
        thumbs: ['400x400', '1200x1200'],
      }),
    ],
  })
}
