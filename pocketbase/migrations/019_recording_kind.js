/**
 * 019 — Grabaciones del usuario (fase 9.6): nuevo tipo de video `recording` y uploads que aceptan
 * video de móvil (mp4, mov, webm) hasta 500 MB.
 *
 * Aplícala a mano (`npm run migrate` en el contenedor de migraciones) antes de usar la subida de
 * grabaciones; sin ella el formulario falla al crear el video.
 */
import { file, select } from '../src/helpers.js'

const KINDS = ['stock_video', 'ai_video', 'real_estate', 'social_post', 'recording']

const UPLOAD_MIMES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'audio/mpeg',
  'audio/wav',
]

export async function up(ctx) {
  await ctx.updateCollection('videos', {
    fields: [select('kind', KINDS, { required: true })],
  })
  await ctx.updateCollection('uploads', {
    fields: [
      file('file', {
        required: true,
        mimeTypes: UPLOAD_MIMES,
        maxSize: 524288000,
        thumbs: [],
      }),
    ],
  })
}

export async function down(ctx) {
  await ctx.updateCollection('videos', {
    fields: [select('kind', KINDS.slice(0, 4), { required: true })],
  })
  await ctx.updateCollection('uploads', {
    fields: [
      file('file', {
        required: true,
        mimeTypes: [
          'image/jpeg',
          'image/png',
          'image/webp',
          'image/gif',
          'video/mp4',
          'audio/mpeg',
          'audio/wav',
        ],
        maxSize: 83886080,
        thumbs: [],
      }),
    ],
  })
}
