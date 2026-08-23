/**
 * 009 — Candado de estilo visual por proyecto IA.
 */
import { text } from '../src/helpers.js'

export async function up(ctx) {
  await ctx.updateCollection('videos', {
    fields: [text('visual_style', { max: 40 })],
  })
}

export async function down(ctx) {
  await ctx.updateCollection('videos', {
    removeFields: ['visual_style'],
  })
}
