/**
 * 014 — Look de cortinillas (fondo + tamaño de logo) en el usuario.
 */
import { json } from '../src/helpers.js'

export async function up(ctx) {
  await ctx.updateCollection('users', {
    fields: [json('bumper_look')],
  })
}

export async function down(ctx) {
  await ctx.updateCollection('users', {
    removeFields: ['bumper_look'],
  })
}
