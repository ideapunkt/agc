import { NextResponse } from 'next/server'
import { createUpload } from '@agc/shared'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'

const MAX_FILES = 40
const MAX_BYTES = 20 * 1024 * 1024

/** Sube fotos. Si viene `video`, las ata a ese proyecto (revisión de placas). */
export async function POST(req: Request) {
  const { user, account } = await requireAccount()
  if (account.status !== 'active') {
    return NextResponse.json({ error: 'Tu acceso está pausado.' }, { status: 403 })
  }

  const form = await req.formData()
  const files = [...form.getAll('files'), ...form.getAll('file')].filter(
    (value): value is File => value instanceof File && value.size > 0,
  )
  if (!files.length) return NextResponse.json({ error: 'No llegó ningún archivo.' }, { status: 400 })
  if (files.length > MAX_FILES) {
    return NextResponse.json({ error: `Máximo ${MAX_FILES} fotos por proyecto.` }, { status: 400 })
  }

  try {
    const pb = await authService()
    const videoId = String(form.get('video') || form.get('video_id') || '').trim()
    let attachVideo: string | undefined
    if (videoId) {
      try {
        const video = await pb
          .collection('videos')
          .getFirstListItem(`id = "${videoId}" && account = "${account.accountId}"`)
        attachVideo = String(video.id)
      } catch {
        return NextResponse.json({ error: 'Ese proyecto no existe o no es tuyo.' }, { status: 404 })
      }
    }
    const items = []
    for (let i = 0; i < files.length; i++) {
      const file = files[i]!
      if (file.size > MAX_BYTES) {
        return NextResponse.json(
          { error: `"${file.name}" pesa más de 20 MB.` },
          { status: 400 },
        )
      }
      const upload = await createUpload(pb, {
        userId: user.id,
        accountId: account.accountId,
        file,
        label: '',
        sortOrder: i,
        videoId: attachVideo,
      })
      items.push({
        id: upload.id,
        name: file.name,
        preview_url: `/api/uploads/${upload.id}/file?thumb=400x400`,
      })
    }
    return NextResponse.json({ items, upload_ids: items.map((row) => row.id) })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'No se pudieron subir las fotos'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
