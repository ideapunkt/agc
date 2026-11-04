import { createUpload, enqueueRecording } from '@agc/shared'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'
import { createErrorResponse, createdResponse, guardAccount, readCreateBody, str } from '@/server/create'

/** La grabación sube por el servidor de la web: tope más bajo que el de PocketBase (500 MB) para no agotar memoria. */
const MAX_RECORDING_BYTES = 300 * 1024 * 1024
const ACCEPTED = ['video/mp4', 'video/quicktime', 'video/webm']

export async function POST(req: Request) {
  const { user, account } = await requireAccount()
  const { isJson, body, fileFields } = await readCreateBody(req)
  const blocked = guardAccount(req, account)
  if (blocked) return blocked
  try {
    const file = fileFields.recording?.[0]
    if (!file) throw new Error('Sube la grabación (mp4, mov o webm).')
    if (!ACCEPTED.includes(file.type)) throw new Error('La grabación debe ser mp4, mov o webm.')
    if (file.size > MAX_RECORDING_BYTES) throw new Error('La grabación pesa más de 300 MB.')
    const pb = await authService()
    const upload = await createUpload(pb, { userId: user.id, accountId: account.accountId, file, label: 'grabación' })
    const created = await enqueueRecording(
      pb,
      { userId: user.id, accountId: account.accountId },
      {
        upload_id: upload.id,
        title: str(body, 'title') || undefined,
        language: str(body, 'language', 'es') || 'es',
        orientation: str(body, 'orientation', 'vertical') === 'horizontal' ? 'horizontal' : 'vertical',
        video_look: str(body, 'video_look') || undefined,
      },
    )
    return createdResponse(req, isJson, created)
  } catch (err) {
    return createErrorResponse(req, isJson, err)
  }
}
