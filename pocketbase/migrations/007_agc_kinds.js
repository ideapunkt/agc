/**
 * 007 — AGC: kinds, prompt, music, uploads, estados ampliados.
 */
import { text, select, file, relation, number, json } from '../src/helpers.js'

const VIDEO_STATUS = [
  'queued',
  'fetch',
  'script',
  'awaiting_review',
  'assets',
  'photos',
  'copy',
  'layout',
  'images',
  'ai_clips',
  'tts',
  'render',
  'ready',
  'failed',
]

const LEDGER_KIND = [
  'openrouter',
  'elevenlabs',
  'pexels',
  'pixabay',
  'image_gen',
  'video_gen',
]

const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const AUDIO_MIMES = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg']

export async function up(ctx) {
  await ctx.updateCollection('videos', {
    fields: [
      select('status', VIDEO_STATUS, { required: true }),
      select(
        'kind',
        ['stock_video', 'ai_video', 'real_estate', 'social_post'],
        { required: true },
      ),
      text('prompt', { max: 8000 }),
      text('music_id', { max: 40 }),
      json('property'),
      json('post_spec'),
      file('output_zip', {
        mimeTypes: ['application/zip', 'application/x-zip-compressed'],
        maxSize: 209715200,
      }),
    ],
  })

  // source_url deja de ser obligatorio (prompt-first)
  await ctx.updateCollection('videos', {
    fields: [{ name: 'source_url', type: 'url', required: false }],
  })

  await ctx.updateCollection('usage_ledger', {
    fields: [select('kind', LEDGER_KIND, { required: true })],
  })

  await ctx.createCollection({
    name: 'uploads',
    fields: [
      relation('user', 'users', { required: true, cascadeDelete: true }),
      relation('account', 'accounts', { required: true, cascadeDelete: true }),
      relation('video', 'videos', { cascadeDelete: true }),
      text('label', { max: 80 }),
      number('sort_order', { min: 0, onlyInt: true }),
      text('vision_notes', { max: 2000 }),
      file('file', {
        required: true,
        mimeTypes: IMAGE_MIMES,
        maxSize: 20971520,
        thumbs: ['400x400', '1200x1200'],
      }),
    ],
    indexes: [
      'CREATE INDEX `idx_uploads_video` ON `uploads` (`video`)',
      'CREATE INDEX `idx_uploads_account` ON `uploads` (`account`)',
    ],
  })
}

export async function down(ctx) {
  await ctx.deleteCollection('uploads', { ifExists: true })
  await ctx.updateCollection('videos', {
    removeFields: ['kind', 'prompt', 'music_id', 'property', 'post_spec', 'output_zip'],
    fields: [
      select(
        'status',
        [
          'queued',
          'fetch',
          'script',
          'awaiting_review',
          'assets',
          'tts',
          'render',
          'ready',
          'failed',
        ],
        { required: true },
      ),
      { name: 'source_url', type: 'url', required: true },
    ],
  })
}
