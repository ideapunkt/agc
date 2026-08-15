/**
 * 002 — Branding por tenant: logo y nombre de marca en users.
 */
import { text, file } from '../src/helpers.js'

const LOGO_MIMES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']

export async function up(ctx) {
  await ctx.updateCollection('users', {
    fields: [
      text('brand_name', { max: 80, presentable: true }),
      file('logo', { mimeTypes: LOGO_MIMES, maxSize: 2_097_152 }),
    ],
  })
}

export async function down(ctx) {
  await ctx.updateCollection('users', {
    removeFields: ['brand_name', 'logo'],
  })
}
