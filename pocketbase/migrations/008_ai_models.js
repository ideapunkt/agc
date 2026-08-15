/**
 * 008 — Modelos OpenRouter por proyecto (imagen / video IA).
 */
import { text } from '../src/helpers.js'

export async function up(ctx) {
  await ctx.updateCollection('videos', {
    fields: [
      text('image_model', { max: 120 }),
      text('video_model', { max: 120 }),
    ],
  })
}

export async function down(ctx) {
  await ctx.updateCollection('videos', {
    removeFields: ['image_model', 'video_model'],
  })
}
