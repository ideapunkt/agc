/**
 * 012 — Los thumbs de imagen rompen el create cuando el archivo es mp4.
 * Sin thumbs, stills y clips IA quedan en uploads y se reutilizan al reabrir.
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
        thumbs: [],
      }),
    ],
  })
}

export async function down(ctx) {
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
