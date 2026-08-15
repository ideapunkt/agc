/**
 * 003 — Modo auto/guiado: pausa de revisión editorial.
 */
import { select, json, text } from '../src/helpers.js'

const VIDEO_STATUS = [
  'queued',
  'fetch',
  'script',
  'awaiting_review',
  'assets',
  'tts',
  'render',
  'ready',
  'failed',
]

const JOB_STATUS = ['pending', 'claimed', 'waiting', 'done', 'failed']

export async function up(ctx) {
  await ctx.updateCollection('videos', {
    fields: [
      select('status', VIDEO_STATUS, { required: true }),
      select('mode', ['auto', 'guided'], { required: true }),
      text('review_gate', { max: 40 }),
      json('draft'),
    ],
  })

  await ctx.updateCollection('jobs', {
    fields: [select('status', JOB_STATUS, { required: true })],
  })

  // Backfill mode for existing videos
  const page = await ctx.client.get('/api/collections/videos/records', { perPage: 200 })
  for (const row of page.items ?? []) {
    if (!row.mode) {
      await ctx.client.patch(`/api/collections/videos/records/${row.id}`, {
        mode: 'auto',
        review_gate: '',
      })
    }
  }
}

export async function down(ctx) {
  await ctx.updateCollection('videos', {
    fields: [
      select(
        'status',
        ['queued', 'fetch', 'script', 'assets', 'tts', 'render', 'ready', 'failed'],
        { required: true },
      ),
    ],
    removeFields: ['mode', 'review_gate', 'draft'],
  })
  await ctx.updateCollection('jobs', {
    fields: [select('status', ['pending', 'claimed', 'done', 'failed'], { required: true })],
  })
}
