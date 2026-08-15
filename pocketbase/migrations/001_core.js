/**
 * 001 — Núcleo: usuarios, API keys, cuotas, videos, jobs, ledger, auditoría.
 * Todas las colecciones quedan deny-all. El BFF y el worker usan la cuenta de servicio.
 */
import { text, number, bool, json, select, file, url, relation, date } from '../src/helpers.js'

const VIDEO_STATUS = ['queued', 'fetch', 'script', 'assets', 'tts', 'render', 'ready', 'failed']
const JOB_STATUS = ['pending', 'claimed', 'done', 'failed']
const LEDGER_KIND = ['openrouter', 'elevenlabs', 'pexels', 'pixabay']

const VIDEO_MIMES = ['video/mp4']
const AUDIO_MIMES = ['audio/mpeg', 'audio/mp3', 'audio/wav']
const IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp']

export async function up(ctx) {
  await ctx.updateCollection('users', {
    fields: [
      bool('is_admin'),
      number('quota_override', { min: 0, onlyInt: true }),
    ],
    rules: {
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
    },
  })

  await ctx.createCollection({
    name: 'api_keys',
    fields: [
      relation('user', 'users', { required: true, cascadeDelete: true }),
      text('key_hash', { required: true, min: 64, max: 64 }),
      text('prefix', { required: true, min: 8, max: 16, presentable: true }),
      date('last_used_at'),
      date('revoked_at'),
    ],
    indexes: [
      'CREATE UNIQUE INDEX `idx_api_keys_hash` ON `api_keys` (`key_hash`)',
      'CREATE INDEX `idx_api_keys_user` ON `api_keys` (`user`)',
    ],
  })

  await ctx.createCollection({
    name: 'instance_settings',
    fields: [
      number('max_videos_per_user', { required: true, min: 0, onlyInt: true }),
      number('max_videos_instance', { required: true, min: 0, onlyInt: true }),
      number('quota_window_days', { required: true, min: 1, onlyInt: true }),
    ],
  })

  await ctx.createCollection({
    name: 'videos',
    fields: [
      relation('user', 'users', { required: true, cascadeDelete: true }),
      url('source_url', { required: true }),
      text('source_title', { max: 300, presentable: true }),
      text('source_excerpt', { max: 4000 }),
      text('summary', { max: 4000 }),
      select('orientation', ['horizontal', 'vertical'], { required: true }),
      text('language', { max: 16 }),
      text('voice_id', { max: 64 }),
      text('slug', { required: true, min: 8, max: 16 }),
      select('status', VIDEO_STATUS, { required: true }),
      text('stage', { max: 40 }),
      text('error', { max: 2000 }),
      json('manifest'),
      json('costs'),
      number('duration_sec', { min: 0 }),
      file('mp4', { mimeTypes: VIDEO_MIMES, maxSize: 209715200 }),
      file('srt', { mimeTypes: ['text/plain', 'application/x-subrip'], maxSize: 1048576 }),
      file('poster', { mimeTypes: IMAGE_MIMES, maxSize: 5242880, thumbs: ['1200x630'] }),
    ],
    indexes: [
      'CREATE UNIQUE INDEX `idx_videos_slug` ON `videos` (`slug`)',
      'CREATE INDEX `idx_videos_user_created` ON `videos` (`user`, `created`)',
      'CREATE INDEX `idx_videos_status` ON `videos` (`status`)',
    ],
  })

  await ctx.createCollection({
    name: 'jobs',
    fields: [
      relation('user', 'users', { required: true, cascadeDelete: true }),
      relation('video', 'videos', { cascadeDelete: true }),
      text('type', { required: true, max: 40 }),
      json('payload'),
      select('status', JOB_STATUS, { required: true }),
      number('attempts', { min: 0, onlyInt: true }),
      text('claimed_by', { max: 80 }),
      date('claimed_at'),
      date('run_after'),
      text('error', { max: 4000 }),
    ],
    indexes: [
      'CREATE INDEX `idx_jobs_status_run` ON `jobs` (`status`, `run_after`)',
      'CREATE INDEX `idx_jobs_video` ON `jobs` (`video`)',
    ],
  })

  await ctx.createCollection({
    name: 'usage_ledger',
    fields: [
      relation('user', 'users', { required: true, cascadeDelete: true }),
      relation('video', 'videos', { cascadeDelete: true }),
      select('kind', LEDGER_KIND, { required: true }),
      number('units', { min: 0 }),
      json('meta'),
    ],
    indexes: ['CREATE INDEX `idx_ledger_user_created` ON `usage_ledger` (`user`, `created`)'],
  })

  await ctx.createCollection({
    name: 'audit_log',
    fields: [
      relation('user', 'users', { cascadeDelete: true }),
      text('action', { required: true, max: 80 }),
      text('target_type', { max: 40 }),
      text('target_id', { max: 32 }),
      json('meta'),
    ],
    indexes: ['CREATE INDEX `idx_audit_created` ON `audit_log` (`created`)'],
  })

  const settings = await ctx.client.get('/api/collections/instance_settings/records', { perPage: 1 })
  if (!settings.items?.length) {
    await ctx.client.post('/api/collections/instance_settings/records', {
      max_videos_per_user: Number(process.env.DEFAULT_MAX_VIDEOS_PER_USER || 10),
      max_videos_instance: Number(process.env.DEFAULT_MAX_VIDEOS_INSTANCE || 200),
      quota_window_days: Number(process.env.QUOTA_WINDOW_DAYS || 30),
    })
  }
}

export async function down(ctx) {
  const names = ['audit_log', 'usage_ledger', 'jobs', 'videos', 'api_keys', 'instance_settings']
  for (const name of names) await ctx.deleteCollection(name, { ifExists: true })
  await ctx.updateCollection('users', {
    removeFields: ['is_admin', 'quota_override'],
  })
}
