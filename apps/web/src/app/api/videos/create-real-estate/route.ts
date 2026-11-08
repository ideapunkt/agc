import { DEFAULT_VOICE_KEY, enqueueRealEstate, parseDurationSec } from '@agc/shared'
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
  captionLookFromBody,
  bumperLookFromBody,
} from '@/server/create'

/** Coordenada válida en texto; vacía si viene rota o fuera de rango. */
function coord(raw: string, limit: number) {
  const value = Number(raw)
  return raw && Number.isFinite(value) && Math.abs(value) <= limit ? String(value) : ''
}

export async function POST(req: Request) {
  const { user, account } = await requireAccount()
  const { isJson, body, files } = await readCreateBody(req)
  const blocked = guardAccount(req, account)
  if (blocked) return blocked

  const raw = (body.property && typeof body.property === 'object'
    ? (body.property as Record<string, unknown>)
    : body) as Record<string, unknown>

  const property = {
    title: str(raw, 'title'),
    location: str(raw, 'location'),
    price: str(raw, 'price'),
    bedrooms: str(raw, 'bedrooms'),
    bathrooms: str(raw, 'bathrooms'),
    area: str(raw, 'area'),
    levels: str(raw, 'levels'),
    lat: coord(str(raw, 'lat'), 90),
    lng: coord(str(raw, 'lng'), 180),
    amenities: str(raw, 'amenities'),
    notes: str(raw, 'notes'),
    copyVoices: list(raw, 'copyVoices'),
  }
  if (!property.title || !property.location) {
    return createErrorResponse(req, isJson, new Error('Faltan título y ubicación de la propiedad.'))
  }
  if (!list(body, 'upload_ids').length && !files.length) {
    return createErrorResponse(req, isJson, new Error('Subí al menos una foto de la propiedad.'))
  }

  const orientation = str(body, 'orientation', 'vertical') === 'horizontal' ? 'horizontal' : 'vertical'
  const language = str(body, 'language', 'es') || 'es'
  const voice = str(body, 'voice')
  const logo = str(body, 'logo')
  const music = str(body, 'music') || 'real_estate'
  const contact_url = str(body, 'contact_url')
  const contact_phone = str(body, 'contact_phone')
  const bumper = str(body, 'bumper', 'out')
  const mode = str(body, 'mode', 'guided') === 'auto' ? 'auto' : 'guided'

  try {
    const pb = await authService()
    const uploadIds = list(body, 'upload_ids')
    if (files.length) {
      uploadIds.push(
        ...(await uploadsFromFiles(pb, { userId: user.id, accountId: account.accountId }, files)),
      )
    }
    const created = await enqueueRealEstate(
      pb,
      { userId: user.id, accountId: account.accountId },
      {
        kind: 'real_estate',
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
        property,
        upload_ids: uploadIds,
        captionLook: captionLookFromBody(body),
        bumperLook: bumperLookFromBody(body),
      },
    )
    return createdResponse(req, isJson, created)
  } catch (err) {
    return createErrorResponse(req, isJson, err)
  }
}
