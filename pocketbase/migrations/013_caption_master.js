/**
 * 013 — Master sin subtítulos para reajustar fuente y tamaño
 * sin rehacer voz ni clips.
 */
import { file } from '../src/helpers.js'

export async function up(ctx) {
  await ctx.updateCollection('videos', {
    fields: [
      file('mp4_clean', { mimeTypes: ['video/mp4'], maxSize: 209715200 }),
    ],
  })
}

export async function down(ctx) {
  await ctx.updateCollection('videos', {
    removeFields: ['mp4_clean'],
  })
}
