/**
 * 016 — El audio de ElevenLabs se publica un rato para que HeyGen lo descargue.
 * uploads solo aceptaba imagen y mp4.
 */
import { file } from '../src/helpers.js'

const IMAGE_VIDEO_AUDIO = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'audio/mpeg',
  'audio/wav',
]

export async function up(ctx) {
  await ctx.updateCollection('uploads', {
    fields: [
      file('file', {
        required: true,
        mimeTypes: IMAGE_VIDEO_AUDIO,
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
        mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4'],
        maxSize: 83886080,
        thumbs: [],
      }),
    ],
  })
}
