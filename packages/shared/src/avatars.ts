import type PocketBase from 'pocketbase'

export type AvatarRow = {
  id: string
  name: string
  person: string
  file: string
  record: Record<string, unknown>
}

function toAvatar(row: Record<string, unknown>): AvatarRow {
  return {
    id: String(row.id),
    name: String(row.name || ''),
    person: String(row.person || ''),
    file: String(row.file || ''),
    record: row,
  }
}

export async function listAccountAvatars(pb: PocketBase, accountId: string): Promise<AvatarRow[]> {
  const rows = await pb.collection('avatars').getList(1, 40, {
    filter: `account = "${accountId}"`,
    sort: '-created',
  })
  return rows.items.map((row) => toAvatar(row))
}

export async function getAccountAvatar(pb: PocketBase, accountId: string, avatarId: string) {
  const row = await pb.collection('avatars').getOne(avatarId)
  if (String(row.account) !== accountId) throw new Error('Ese avatar no es de esta cuenta.')
  return toAvatar(row)
}

export async function avatarFileUrl(pb: PocketBase, avatar: AvatarRow) {
  if (!avatar.file) return ''
  const token = await pb.files.getToken()
  return pb.files.getURL(avatar.record as never, avatar.file, { token })
}
