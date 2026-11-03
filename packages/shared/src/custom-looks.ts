import type PocketBase from 'pocketbase'
import { z } from 'zod'

const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i)

/** Tema que Remotion aplica a las escenas gráficas: acento + `surface` del look. */
export const themeSchema = z.object({
  accent: hexColor,
  surface: z.object({
    tone: z.enum(['dark', 'light']),
    bg: hexColor,
    ink: hexColor,
    style: z.enum(['glow', 'grid', 'flat']),
    accent2: hexColor.optional(),
    display: z.enum(['sans', 'condensed', 'serif', 'geometric', 'elegant', 'mono', 'grotesk']),
    radius: z.number().min(0).max(999),
    card: z.enum(['tint', 'solid', 'outline']),
    motif: z.enum(['none', 'rings', 'circles']),
  }),
})
export type ThemeOverride = z.infer<typeof themeSchema>

export type CustomLookRow = { id: string; name: string; theme: ThemeOverride }

function toRow(row: Record<string, unknown>): CustomLookRow | null {
  const theme = themeSchema.safeParse(row.theme)
  if (!theme.success) return null
  return { id: String(row.id), name: String(row.name || ''), theme: theme.data }
}

export async function listCustomLooks(pb: PocketBase, accountId: string): Promise<CustomLookRow[]> {
  const rows = await pb.collection('custom_looks').getList(1, 40, {
    filter: `account = "${accountId}"`,
    sort: '-created',
  })
  return rows.items.map((row) => toRow(row)).filter((row): row is CustomLookRow => row !== null)
}

export async function getCustomLook(pb: PocketBase, accountId: string, id: string): Promise<CustomLookRow> {
  const row = await getOwnedRow(pb, accountId, id)
  const parsed = toRow(row)
  if (!parsed) throw new Error('El look guardado está dañado.')
  return parsed
}

function cleanName(name: string) {
  return name.trim().slice(0, 60)
}

export async function renameCustomLook(pb: PocketBase, accountId: string, id: string, name: string) {
  const next = cleanName(name)
  if (!next) throw new Error('El nombre no puede estar vacío.')
  await getOwnedRow(pb, accountId, id)
  await pb.collection('custom_looks').update(id, { name: next })
  return { id, name: next }
}

export async function deleteCustomLook(pb: PocketBase, accountId: string, id: string) {
  await getOwnedRow(pb, accountId, id)
  await pb.collection('custom_looks').delete(id)
}

async function getOwnedRow(pb: PocketBase, accountId: string, id: string) {
  const row = await pb.collection('custom_looks').getOne(id)
  if (String(row.account) !== accountId) throw new Error('Ese look no es de esta cuenta.')
  return row
}

export async function createCustomLook(
  pb: PocketBase,
  opts: { accountId: string; userId: string; name: string; theme: ThemeOverride },
) {
  return pb.collection('custom_looks').create({
    account: opts.accountId,
    user: opts.userId,
    name: cleanName(opts.name) || 'Look propio',
    theme: opts.theme,
  })
}
