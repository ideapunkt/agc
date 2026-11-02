/**
 * 018 — Métricas de cada montaje: motor usado, intentos, tiempo y si hubo que caer a ffmpeg.
 * Sirve para medir la tasa de fallback y los tiempos reales (fase 0 y 1 del plan).
 */
import { bool, number, relation, select, text } from '../src/helpers.js'

export async function up(ctx) {
  await ctx.createCollection({
    name: 'render_metrics',
    fields: [
      relation('account', 'accounts', { cascadeDelete: true }),
      relation('video', 'videos', { cascadeDelete: true }),
      select('engine', ['remotion', 'ffmpeg'], { required: true }),
      bool('ok'),
      bool('fallback'),
      number('attempts', { min: 0 }),
      number('seconds', { min: 0 }),
      number('video_seconds', { min: 0 }),
      number('scenes', { min: 0 }),
      number('mp4_mb', { min: 0 }),
      text('orientation', { max: 16 }),
      text('visual_mode', { max: 24 }),
      text('look', { max: 40 }),
      text('error', { max: 400 }),
    ],
    indexes: [
      'CREATE INDEX `idx_render_metrics_created` ON `render_metrics` (`created`)',
      'CREATE INDEX `idx_render_metrics_video` ON `render_metrics` (`video`)',
    ],
  })
}

export async function down(ctx) {
  await ctx.deleteCollection('render_metrics', { ifExists: true })
}
