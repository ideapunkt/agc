import { DEFAULT_MUSIC_KEY, DEFAULT_VOICE_KEY, enqueueStockVideo, parseDurationSec } from '@agc/shared'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'
import { redirect303 } from '@/server/http'
import {
  createErrorResponse,
  createdResponse,
  guardAccount,
  list,
  readCreateBody,
  uploadsFromFiles,
  str,
  captionLookFromBody,
  bumperLookFromBody,
  videoLookFromBody,
  visualModeFromBody,
} from '@/server/create'

export async function POST(req: Request) {
  const { user, account } = await requireAccount()
  const { isJson, body, fileFields } = await readCreateBody(req)
  const blocked = guardAccount(req, account)
  if (blocked) return blocked

  const prompt = str(body, 'prompt')
  const orientation = str(body, 'orientation', 'vertical')
  const language = str(body, 'language', 'es') || 'es'
  const voice = str(body, 'voice')
  const logo = str(body, 'logo')
  const music = str(body, 'music') || DEFAULT_MUSIC_KEY
  const contact_url = str(body, 'contact_url')
  const contact_phone = str(body, 'contact_phone')
  const bumper = str(body, 'bumper', 'out')
  const mode = str(body, 'mode', 'auto') === 'guided' ? 'guided' : 'auto'

  if (prompt.length < 12) {
    return isJson
      ? createErrorResponse(req, true, new Error('Contá un poco más en el prompt (mínimo 12 caracteres).'))
      : redirect303(req, '/app/nuevo?error=Cont%C3%A1%20un%20poco%20m%C3%A1s%20en%20el%20prompt')
  }
  if (orientation !== 'horizontal' && orientation !== 'vertical') {
    return createErrorResponse(req, isJson, new Error('Orientación inválida'))
  }

  try {
    const pb = await authService()
    const uploadIds = list(body, 'upload_ids')
    const owner = { userId: user.id, accountId: account.accountId }
    const images = fileFields.files || []
    if (images.length) uploadIds.push(...(await uploadsFromFiles(pb, owner, images.slice(0, 8))))
    const styleFile = (fileFields.style_ref || [])[0]
    const styleUploadId = styleFile ? (await uploadsFromFiles(pb, owner, [styleFile]))[0] : undefined
    const created = await enqueueStockVideo(
      pb,
      { userId: user.id, accountId: account.accountId },
      {
        kind: 'stock_video',
        prompt,
        orientation,
        language,
        voice: voice || DEFAULT_VOICE_KEY,
        logo: logo || undefined,
        music,
        contact_url: contact_url || undefined,
        contact_phone: contact_phone || undefined,
        bumper: bumper === 'none' || bumper === 'in_out' ? bumper : 'out',
        mode,
        duration_sec: parseDurationSec(str(body, 'duration_sec')),
        captionLook: captionLookFromBody(body),
        bumperLook: bumperLookFromBody(body),
        videoLook: videoLookFromBody(body),
        visualMode: visualModeFromBody(body),
        upload_ids: uploadIds.length ? uploadIds.slice(0, 8) : undefined,
        style_upload_id: styleUploadId,
        custom_look_id: str(body, 'custom_look_id') || undefined,
        save_look_as: str(body, 'save_look_as') || undefined,
      },
    )
    return createdResponse(req, isJson, created)
  } catch (err) {
    return createErrorResponse(req, isJson, err)
  }
}
