import type PocketBase from 'pocketbase'

export type UploadRow = {
  id: string
  label: string
  sortOrder: number
  visionNotes: string
  file: string
  fileName: string
  record: Record<string, unknown>
}

function toUpload(row: Record<string, unknown>): UploadRow {
  return {
    id: String(row.id),
    label: String(row.label || ''),
    sortOrder: Number(row.sort_order || 0),
    visionNotes: String(row.vision_notes || ''),
    file: String(row.file || ''),
    fileName: String(row.file || ''),
    record: row,
  }
}

export async function createUpload(
  pb: PocketBase,
  opts: {
    userId: string
    accountId: string
    file: File
    label?: string
    sortOrder?: number
    videoId?: string
  },
) {
  const row = await pb.collection('uploads').create({
    user: opts.userId,
    account: opts.accountId,
    label: (opts.label || '').slice(0, 80),
    sort_order: opts.sortOrder ?? 0,
    ...(opts.videoId ? { video: opts.videoId } : {}),
    file: opts.file,
  })
  return toUpload(row)
}

export async function getUpload(pb: PocketBase, uploadId: string): Promise<UploadRow> {
  return toUpload(await pb.collection('uploads').getOne(uploadId))
}

export async function listVideoUploads(pb: PocketBase, videoId: string): Promise<UploadRow[]> {
  const rows = await pb.collection('uploads').getFullList({
    filter: `video = "${videoId}"`,
    sort: 'sort_order,created',
  })
  return rows.map((row) => toUpload(row))
}

export async function listAccountUploads(
  pb: PocketBase,
  accountId: string,
  ids: string[],
): Promise<UploadRow[]> {
  const out: UploadRow[] = []
  for (const id of ids) {
    const row = await pb.collection('uploads').getOne(id)
    if (String(row.account) !== accountId) throw new Error('Upload no pertenece a esta cuenta.')
    out.push(toUpload(row))
  }
  return out
}

/** URL firmada para leer un upload (thumb opcional, ej. 400x400). */
export async function uploadFileUrl(pb: PocketBase, upload: UploadRow, thumb?: string) {
  if (!upload.file) return ''
  const token = await pb.files.getToken()
  return pb.files.getURL(upload.record as never, upload.file, {
    token,
    ...(thumb ? { thumb } : {}),
  })
}

/** Descarga bytes de un upload protegido usando file token. */
export async function fetchUploadBytes(pb: PocketBase, upload: UploadRow, thumb?: string) {
  const url = await uploadFileUrl(pb, upload, thumb)
  if (!url) throw new Error(`Upload ${upload.id} sin archivo`)
  const origin = pb.baseUrl.replace(/\/+$/, '')
  const res = await fetch(url, { headers: { Origin: origin, Referer: `${origin}/_/` } })
  if (!res.ok) throw new Error(`No se pudo leer el upload ${upload.id} (${res.status})`)
  return {
    bytes: Buffer.from(await res.arrayBuffer()),
    contentType: res.headers.get('content-type') || 'image/jpeg',
  }
}
