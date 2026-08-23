/**
 * 010 — Contacto de marca (url + teléfono) en el usuario.
 */
import { text } from '../src/helpers.js'

export async function up(ctx) {
  await ctx.updateCollection('users', {
    fields: [text('contact_url', { max: 200 }), text('contact_phone', { max: 40 })],
  })
}

export async function down(ctx) {
  await ctx.updateCollection('users', {
    removeFields: ['contact_url', 'contact_phone'],
  })
}
