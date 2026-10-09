import {
  DEFAULT_IMAGE_MODEL_KEY,
  DEFAULT_MUSIC_KEY,
  DEFAULT_STYLE_KEY,
  DEFAULT_VIDEO_MODEL_KEY,
  DEFAULT_VOICE_KEY,
  enqueueAiVideo,
  parseDurationSec,
} from '@agc/shared'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'
import {
  createErrorResponse,
  createdResponse,
  guardAccount,
  readCreateBody,
  str,
  captionLookFromBody,
  bumperLookFromBody,
} from '@/server/create'

export async function POST(req: Request) {
  const { user, account } = await requireAccount()
  const { isJson, body } = await readCreateBody(req)
  const blocked = guardAccount(req, account)
  if (blocked) return blocked

  const prompt = str(body, 'prompt')
  const orientation = str(body, 'orientation', 'vertical')
  const language = str(body, 'language', 'es') || 'es'
  const voice = str(body, 'voice')
  const logo = str(body, 'logo')
  const music = str(body, 'music') || DEFAULT_MUSIC_KEY
  const image_model = str(body, 'image_model') || DEFAULT_IMAGE_MODEL_KEY
  const video_model = str(body, 'video_model') || DEFAULT_VIDEO_MODEL_KEY
  const visual_style = str(body, 'visual_style') || DEFAULT_STYLE_KEY
  const motionRaw = str(body, 'motion')
  const motion =
    motionRaw === 'ken_burns' ? 'ken_burns' : motionRaw === 'presenter' ? 'presenter' : 'animate'
  const contact_url = str(body, 'contact_url')
  const contact_phone = str(body, 'contact_phone')
  const bumper = str(body, 'bumper', 'out')
  const mode = str(body, 'mode', 'guided') === 'auto' ? 'auto' : 'guided'

  if (prompt.length < 12) {
    return createErrorResponse(
      req,
      isJson,
      new Error('Contá un poco más en el prompt (mínimo 12 caracteres).'),
    )
  }
  if (orientation !== 'horizontal' && orientation !== 'vertical') {
    return createErrorResponse(req, isJson, new Error('Orientación inválida'))
  }

  try {
    const pb = await authService()
    const created = await enqueueAiVideo(
      pb,
      { userId: user.id, accountId: account.accountId },
      {
        kind: 'ai_video',
        prompt,
        orientation,
        language,
        voice: voice || DEFAULT_VOICE_KEY,
        logo: logo || undefined,
        music,
        image_model,
        video_model,
        visual_style,
        motion,
        person: str(body, 'person') || undefined,
        scenario: str(body, 'scenario') || undefined,
        avatar_id: str(body, 'avatar_id') || undefined,
        contact_url: contact_url || undefined,
        contact_phone: contact_phone || undefined,
        bumper: bumper === 'none' || bumper === 'in_out' ? bumper : 'out',
        mode,
        duration_sec: parseDurationSec(str(body, 'duration_sec')),
        captionLook: captionLookFromBody(body),
        bumperLook: bumperLookFromBody(body),
      },
    )
    return createdResponse(req, isJson, created)
  } catch (err) {
    return createErrorResponse(req, isJson, err)
  }
}
