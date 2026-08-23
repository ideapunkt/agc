import { enqueueSocialPost, SOCIAL_FORMATS, type SocialFormat } from '@agc/shared'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'
import {
  createErrorResponse,
  createdResponse,
  guardAccount,
  list,
  readCreateBody,
  str,
  uploadsFromFiles,
} from '@/server/create'

export async function POST(req: Request) {
  const { user, account } = await requireAccount()
  const { isJson, body, files } = await readCreateBody(req)
  const blocked = guardAccount(req, account)
  if (blocked) return blocked

  const prompt = str(body, 'prompt')
  const format = str(body, 'format', 'instagram_feed') as SocialFormat
  const postType = str(body, 'postType', 'single') === 'carousel' ? 'carousel' : 'single'
  const carouselKind = str(body, 'carouselKind')
  const language = str(body, 'language', 'es') || 'es'
  const logo = str(body, 'logo')
  const contact_url = str(body, 'contact_url')
  const contact_phone = str(body, 'contact_phone')
  const mode = str(body, 'mode', 'guided') === 'auto' ? 'auto' : 'guided'

  if (prompt.length < 8) {
    return createErrorResponse(req, isJson, new Error('Contá qué querés postear (mínimo 8 caracteres).'))
  }
  if (!SOCIAL_FORMATS.includes(format)) {
    return createErrorResponse(req, isJson, new Error('Formato de post inválido'))
  }

  try {
    const pb = await authService()
    const uploadIds = list(body, 'upload_ids')
    if (files.length) {
      uploadIds.push(
        ...(await uploadsFromFiles(pb, { userId: user.id, accountId: account.accountId }, files)),
      )
    }
    const created = await enqueueSocialPost(
      pb,
      { userId: user.id, accountId: account.accountId },
      {
        kind: 'social_post',
        prompt,
        format,
        postType,
        carouselKind: carouselKind || undefined,
        language,
        logo: logo || undefined,
        contact_url: contact_url || undefined,
        contact_phone: contact_phone || undefined,
        mode,
        upload_ids: uploadIds.length ? uploadIds : undefined,
      },
    )
    return createdResponse(req, isJson, created)
  } catch (err) {
    return createErrorResponse(req, isJson, err)
  }
}
