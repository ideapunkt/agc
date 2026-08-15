import type PocketBase from 'pocketbase'

export async function saveUploads(
  pb: PocketBase,
  opts: { userId: string; accountId: string; files: File[]; videoId?: string },
) {
  const ids: string[] = []
  for (let i = 0; i < opts.files.length; i++) {
    const file = opts.files[i]!
    const row = await pb.collection('uploads').create({
      user: opts.userId,
      account: opts.accountId,
      video: opts.videoId || undefined,
      label: '',
      sort_order: i,
      vision_notes: '',
      file,
    })
    ids.push(row.id as string)
  }
  return ids
}
