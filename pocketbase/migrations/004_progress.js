/**
 * 004 — Progreso de producción (logs + ETA) en videos.
 */
import { json } from '../src/helpers.js'

export async function up(ctx) {
  await ctx.updateCollection('videos', {
    fields: [json('progress')],
  })
}

export async function down(ctx) {
  await ctx.updateCollection('videos', {
    removeFields: ['progress'],
  })
}
