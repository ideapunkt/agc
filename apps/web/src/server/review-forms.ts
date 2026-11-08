import type PocketBase from 'pocketbase'
import {
  captionLookFromFields,
  parseVideoLookKey,
  reviewGateSchema,
  updateVideoDraft,
  type ReviewGate,
  type SocialFormat,
} from '@agc/shared'

export function gateFromValue(value: FormDataEntryValue | null | undefined): ReviewGate {
  const parsed = reviewGateSchema.safeParse(String(value ?? 'script'))
  return parsed.success ? parsed.data : 'script'
}

function text(form: FormData, key: string, fallback = '') {
  const value = form.get(key)
  return value === null ? fallback : String(value).trim()
}

/** Escena gráfica del modo `motion`: tipo, etiqueta y datos (JSON editable) de la escena `i`. */
function motionSceneFromForm(form: FormData, i: number) {
  const type = text(form, `scene_${i}_type`)
  if (!type) return {}
  const raw = text(form, `scene_${i}_data`)
  let data: Record<string, unknown> | undefined
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as unknown
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) data = parsed as Record<string, unknown>
    } catch {
      throw new Error(`Escena ${i + 1}: los datos no son un JSON válido.`)
    }
  }
  return { type, label: text(form, `scene_${i}_label`), ...(data ? { data } : {}) }
}

/** Escenas de guión/clips/imágenes: mismos campos, distintos gates. */
export function sceneDraftFromForm(form: FormData) {
  const sceneCount = Number(form.get('scene_count') || 0)
  const scenes = []
  for (let i = 0; i < sceneCount; i++) {
    scenes.push({
      narration: text(form, `scene_${i}_narration`),
      visualQuery: text(form, `scene_${i}_visualQuery`),
      onScreenTitle: text(form, `scene_${i}_onScreenTitle`),
      ...motionSceneFromForm(form, i),
      ...(form.has(`scene_${i}_imagePrompt`)
        ? { imagePrompt: text(form, `scene_${i}_imagePrompt`) }
        : {}),
      ...(text(form, `scene_${i}_imagePath`)
        ? { imagePath: text(form, `scene_${i}_imagePath`) }
        : {}),
      ...(text(form, `scene_${i}_imageUploadId`)
        ? { imageUploadId: text(form, `scene_${i}_imageUploadId`) }
        : {}),
      ...(text(form, `scene_${i}_imageUrl`)
        ? { imageUrl: text(form, `scene_${i}_imageUrl`) }
        : {}),
      ...(form.has(`scene_${i}_motionPrompt`)
        ? { motionPrompt: text(form, `scene_${i}_motionPrompt`) }
        : {}),
      ...(text(form, `scene_${i}_motionMode`) === 'animate' ||
      text(form, `scene_${i}_motionMode`) === 'ken_burns'
        ? { motionMode: text(form, `scene_${i}_motionMode`) as 'animate' | 'ken_burns' }
        : {}),
      ...(text(form, `scene_${i}_visualSource`) === 'avatar' ||
      text(form, `scene_${i}_visualSource`) === 'stock'
        ? { visualSource: text(form, `scene_${i}_visualSource`) as 'avatar' | 'stock' }
        : {}),
      ...(form.has(`scene_${i}_setting`) ? { setting: text(form, `scene_${i}_setting`) } : {}),
      ...(form.has(`scene_${i}_action`) ? { action: text(form, `scene_${i}_action`) } : {}),
      ...(text(form, `scene_${i}_clipPath`) ? { clipPath: text(form, `scene_${i}_clipPath`) } : {}),
      ...(text(form, `scene_${i}_clipUrl`) ? { clipUrl: text(form, `scene_${i}_clipUrl`) } : {}),
      ...(text(form, `scene_${i}_clipUploadId`)
        ? { clipUploadId: text(form, `scene_${i}_clipUploadId`) }
        : {}),
    })
  }
  let cast: { name: string; look: string }[] | undefined
  const castJson = text(form, 'cast_json')
  if (castJson) {
    try {
      const parsed = JSON.parse(castJson) as { name?: string; look?: string }[]
      if (Array.isArray(parsed)) {
        cast = parsed
          .map((member) => ({
            name: String(member?.name || '').trim(),
            look: String(member?.look || '').trim(),
          }))
          .filter((member) => member.name && member.look)
      }
    } catch {
      cast = undefined
    }
  }
  return {
    title: text(form, 'title'),
    summary: text(form, 'summary'),
    sourceTitle: text(form, 'sourceTitle'),
    sourceExcerpt: text(form, 'sourceExcerpt'),
    sourceUrl: text(form, 'sourceUrl') || undefined,
    prompt: text(form, 'prompt') || undefined,
    language: text(form, 'language', 'es') || 'es',
    musicId: text(form, 'musicId') || undefined,
    visualStyle: text(form, 'visualStyle') || undefined,
    styleLabel: text(form, 'styleLabel') || undefined,
    ...(text(form, 'motionIntent') === 'animate' ||
    text(form, 'motionIntent') === 'ken_burns' ||
    text(form, 'motionIntent') === 'presenter'
      ? { motionIntent: text(form, 'motionIntent') as 'animate' | 'ken_burns' | 'presenter' }
      : {}),
    ...(form.has('targetDurationSec')
      ? { targetDurationSec: Number(form.get('targetDurationSec')) || undefined }
      : {}),
    ...(text(form, 'videoLook') ? { videoLook: parseVideoLookKey(text(form, 'videoLook')) } : {}),
    ...(form.has('caption_font') || form.has('caption_size_pct') || form.has('caption_placement')
      ? {
          captionLook: captionLookFromFields({
            font: text(form, 'caption_font'),
            sizePct: text(form, 'caption_size_pct'),
            placement: text(form, 'caption_placement'),
          }),
        }
      : {}),
    cast,
    scenes,
    ...(text(form, 'portrait_upload_id') || form.has('presenter_person') || form.has('presenter_scenario')
      ? {
          presenter: {
            ...(text(form, 'portrait_upload_id')
              ? { portraitUploadId: text(form, 'portrait_upload_id') }
              : {}),
            ...(form.has('presenter_person') ? { person: text(form, 'presenter_person') } : {}),
            ...(form.has('presenter_scenario') ? { scenario: text(form, 'presenter_scenario') } : {}),
          },
        }
      : {}),
  }
}

export function photosFromForm(form: FormData) {
  const count = Number(form.get('photo_count') || 0)
  const photos: {
    uploadId: string
    label: string
    order: number
    visionNotes: string
    included: boolean
    zone: string
  }[] = []
  for (let i = 0; i < count; i++) {
    const uploadId = text(form, `photo_${i}_uploadId`)
    if (!uploadId) continue
    photos.push({
      uploadId,
      label: text(form, `photo_${i}_label`),
      order: Number(form.get(`photo_${i}_order`) ?? i),
      visionNotes: text(form, `photo_${i}_visionNotes`),
      included: form.get(`photo_${i}_included`) === '1',
      zone: text(form, `photo_${i}_zone`),
    })
  }
  return photos
}

export function copyScenesFromForm(form: FormData) {
  const count = Number(form.get('scene_count') || 0)
  if (!count) return undefined
  const scenes: { narration: string; onScreenTitle: string; photoUploadId: string }[] = []
  for (let i = 0; i < count; i++) {
    scenes.push({
      narration: text(form, `scene_${i}_narration`),
      onScreenTitle: text(form, `scene_${i}_onScreenTitle`),
      photoUploadId: text(form, `scene_${i}_photoUploadId`),
    })
  }
  return scenes
}

export function socialDraftFromForm(form: FormData) {
  const count = Number(form.get('slide_count') || 0)
  const slides = []
  for (let i = 0; i < count; i++) {
    const headline = text(form, `slide_${i}_headline`)
    if (!headline) continue
    slides.push({
      headline,
      body: text(form, `slide_${i}_body`),
      imagePrompt: text(form, `slide_${i}_imagePrompt`) || undefined,
      uploadId: text(form, `slide_${i}_uploadId`) || undefined,
      imagePath: text(form, `slide_${i}_imagePath`) || undefined,
      layout: text(form, `slide_${i}_layout`) || undefined,
      palette: text(form, `slide_${i}_palette`) || undefined,
    })
  }
  return {
    title: text(form, 'title'),
    caption: text(form, 'caption'),
    format: text(form, 'format', 'instagram_feed') as SocialFormat,
    postType: text(form, 'postType', 'single') === 'carousel' ? ('carousel' as const) : ('single' as const),
    carouselKind: text(form, 'carouselKind') || undefined,
    slides,
  }
}

/** Guarda el borrador del gate correspondiente si el form trae sus campos. */
export async function saveDraftFromForm(
  pb: PocketBase,
  accountId: string,
  videoId: string,
  form: FormData,
  gate: ReviewGate,
) {
  if (gate === 'layout') {
    return updateVideoDraft(pb, accountId, videoId, socialDraftFromForm(form), gate)
  }
  if (gate === 'overlays') {
    return updateVideoDraft(pb, accountId, videoId, recordingDraftFromForm(form), gate)
  }
  return updateVideoDraft(pb, accountId, videoId, sceneDraftFromForm(form), gate)
}

/** Borrador de una grabación: el formulario lo manda entero como JSON en `recording_draft`. */
function recordingDraftFromForm(form: FormData) {
  const raw = text(form, 'recording_draft')
  try {
    return JSON.parse(raw) as unknown
  } catch {
    throw new Error('El borrador de la grabación no es un JSON válido.')
  }
}

export function formHasDraft(form: FormData, gate: ReviewGate) {
  if (gate === 'overlays') return form.has('recording_draft')
  if (gate === 'layout') return form.has('slide_count') && form.has('caption')
  if (gate === 'photo_order') return form.has('photo_count')
  if (gate === 'copy') return form.has('copy_key')
  return form.has('title') && form.has('scene_count')
}
