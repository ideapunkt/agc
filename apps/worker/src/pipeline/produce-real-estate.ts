import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type PocketBase from 'pocketbase'
import {
  COPY_VOICE_PRESETS,
  fetchUploadBytes,
  listVideoUploads,
  realEstateDraftSchema,
  type PropertyInput,
  type ProductionProgress,
  type RealEstateDraft,
  type UploadRow,
  nativeClipSec,
  SPEECH_TAIL_SEC,
  parseDurationSec,
} from '@agc/shared'
import { chatJson, visionJson } from './openrouter.js'
import {
  createLogger,
  ledger,
  pauseReview,
  prepareWorkDir,
  mergeProjectBrand,
  resolveBrand,
  type JobRow,
  type ProduceResult,
} from './common.js'
import { voiceAndRender } from './voice-render.js'
import { resolveCaptionLook, restyleCaptionsIfRequested } from './restyle-captions.js'

type VisionPhoto = { index: number; label: string; notes: string; order: number }

/** fotos + ficha → orden con visión → variantes de copy → slideshow con voz. */
export async function produceRealEstate(pb: PocketBase, job: JobRow): Promise<ProduceResult> {
  const videoId = String(job.video || '')
  if (!videoId) throw new Error('Job sin video asociado')
  const video = await pb.collection('videos').getOne(videoId)
  const payload = (job.payload ?? {}) as {
    orientation?: 'horizontal' | 'vertical'
    language?: string
    voice?: string
    logo_key?: string
    music_id?: string
    contact_url?: string
    contact_phone?: string
    bumper?: string
    mode?: 'auto' | 'guided'
    property?: PropertyInput
    resume_from?: 'start' | 'copy' | 'tts' | 'captions'
    target_duration_sec?: number
    captionLook?: unknown
  }
  const orientation = (payload.orientation || video.orientation || 'vertical') as
    | 'horizontal'
    | 'vertical'
  const language = String(payload.language || video.language || 'es')
  const voice = String(payload.voice || video.voice_id || '')
  const logoKey = String(payload.logo_key || video.logo_key || '').trim().toLowerCase()
  const musicId = String(payload.music_id || video.music_id || 'real_estate')
  const mode = (payload.mode || video.mode || 'guided') as 'auto' | 'guided'
  const resumeFrom = payload.resume_from || 'start'
  const durationSec = parseDurationSec(
    payload.target_duration_sec ?? (video.draft as RealEstateDraft | undefined)?.targetDurationSec,
  )
  const property = (payload.property || video.property || {}) as PropertyInput
  const voiceKeys: string[] = property.copyVoices?.length
    ? [...property.copyVoices]
    : COPY_VOICE_PRESETS.slice(0, 3).map((preset) => preset.key)

  const { workDir, publicDir } = await prepareWorkDir(videoId)
  const logger = createLogger(pb, videoId, (video.progress || null) as ProductionProgress | null)
  const { log } = logger
  const captionLook = resolveCaptionLook(video, payload)

  if (
    await restyleCaptionsIfRequested({
      pb,
      logger,
      videoId,
      video,
      payload,
    })
  ) {
    return { paused: false }
  }
  const brand = mergeProjectBrand(await resolveBrand(pb, video, logoKey, publicDir), payload)
    const uploads = await listVideoUploads(pb, videoId)
    if (!uploads.length) throw new Error('Este proyecto no tiene fotos cargadas')
    const uploadById = new Map(uploads.map((row) => [row.id, row]))

    let draft: RealEstateDraft =
      resumeFrom !== 'start' && video.draft
        ? realEstateDraftSchema.parse(video.draft)
        : { title: '', summary: '', language, targetDurationSec: durationSec, photos: [], copyVariants: [] }

    if (resumeFrom === 'start') {
      await log({
        status: 'photos',
        phase: 'photos',
        percent: 8,
        etaSec: uploads.length * 6 + 30,
        message: 'Leyendo las fotos',
        line: `vision · ${uploads.length} fotos`,
      })
      const ordered = await describePhotos(uploads, property, language, pb)
      await ledger(pb, video.user, videoId, 'openrouter', 1, {
        step: 'vision',
        photos: uploads.length,
      })
      draft = {
        title: property.title || '',
        summary: property.notes || '',
        language,
        photos: ordered.map((row, i) => ({
          uploadId: uploads[row.index]?.id || uploads[i]!.id,
          label: row.label,
          order: i,
          visionNotes: row.notes,
          fileName: uploads[row.index]?.fileName || '',
        })),
        copyVariants: [],
        captionLook,
      }
      await pb.collection('videos').update(videoId, { draft })
      for (const photo of draft.photos) {
        await pb
          .collection('uploads')
          .update(photo.uploadId, {
            label: photo.label,
            sort_order: photo.order,
            vision_notes: photo.visionNotes,
          })
          .catch(() => undefined)
      }
      await log({
        phase: 'photos',
        percent: 18,
        etaSec: 30,
        message: 'Fotos ordenadas',
        line: `orden ${draft.photos.map((p) => p.label || 'foto').join(' → ').slice(0, 160)}`,
      })

      if (mode === 'guided') {
        await pauseReview(pb, job.id, videoId, 'photo_order')
        return { paused: true, gate: 'photo_order' }
      }
    }

    if (resumeFrom !== 'tts') {
      await log({
        status: 'copy',
        phase: 'copy',
        percent: 24,
        etaSec: 40,
        message: 'Escribiendo variantes de copy',
        line: `copy · ${voiceKeys.join(', ')}`,
      })
      draft.targetDurationSec = durationSec
      draft.copyVariants = await writeCopyVariants({
        property,
        language,
        voiceKeys,
        photos: draft.photos,
        durationSec,
      })
      if (!draft.selectedCopyKey) draft.selectedCopyKey = draft.copyVariants[0]?.key
      const selected = draft.copyVariants.find((row) => row.key === draft.selectedCopyKey)
      draft.title = selected?.title || draft.title || property.title
      draft.summary = selected?.summary || draft.summary
      await ledger(pb, video.user, videoId, 'openrouter', 1, { step: 'copy', voices: voiceKeys })
      await pb.collection('videos').update(videoId, {
        draft,
        summary: (draft.summary || '').slice(0, 4000),
        source_title: (draft.title || '').slice(0, 300),
      })
      await log({
        phase: 'copy',
        percent: 32,
        etaSec: 20,
        message: 'Copy listo',
        line: `copy variants ${draft.copyVariants.map((v) => v.key).join(', ')}`,
      })

      if (mode === 'guided' && resumeFrom === 'copy') {
        await pauseReview(pb, job.id, videoId, 'copy')
        return { paused: true, gate: 'copy' }
      }
    }

    const selected =
      draft.copyVariants.find((row) => row.key === draft.selectedCopyKey) || draft.copyVariants[0]
    if (!selected) throw new Error('No hay copy seleccionado')
    const photos = [...draft.photos].sort((a, b) => a.order - b.order)
    if (!photos.length) throw new Error('No hay fotos ordenadas')

    const scenes = buildScenes(selected, photos)
    draft.scenes = scenes.map((scene) => ({
      narration: scene.narration,
      onScreenTitle: scene.onScreenTitle,
      photoUploadId: scene.photoUploadId,
      visualQuery: 'property tour',
    }))
    await pb.collection('videos').update(videoId, { draft })

    draft.captionLook = draft.captionLook || captionLook
    await voiceAndRender({
      pb,
      logger,
      videoId,
      userId: String(video.user),
      slug: String(video.slug),
      kind: 'real_estate',
      workDir,
      publicDir,
      orientation,
      language,
      voice,
      brandName: brand.brandName,
      logoSrc: brand.logoSrc,
      contactUrl: brand.contactUrl,
      contactPhone: brand.contactPhone,
      bumper: brand.bumper,
      musicId,
      targetDurationSec: durationSec,
      title: selected.title || property.title,
      summary: selected.summary || draft.summary || '',
      sourceDomain: '',
      prompt: `${property.title} · ${property.location}`,
      captionLook: draft.captionLook || captionLook,
      defaultClipSec: nativeClipSec('ken_burns'),
      scenes: scenes.map((scene) => ({
        narration: scene.narration,
        onScreenTitle: scene.onScreenTitle,
        visualQuery: scene.label,
        resolveMedia: async (index) => {
          const upload = uploadById.get(scene.photoUploadId)
          if (!upload) throw new Error(`Falta la foto de la escena ${index + 1}`)
          const { bytes } = await fetchUploadBytes(pb, upload, '1200x1200')
          const file = `photo-${index}.jpg`
          await writeFile(join(publicDir, file), bytes)
          return { imageSrc: file }
        },
      })),
    })
    return { paused: false }
}

/** Visión multimodal: etiqueta cada foto y propone el orden del recorrido. */
async function describePhotos(
  uploads: UploadRow[],
  property: PropertyInput,
  language: string,
  pb: PocketBase,
): Promise<VisionPhoto[]> {
  const images: { dataUrl: string; note?: string }[] = []
  for (const upload of uploads) {
    const { bytes, contentType } = await fetchUploadBytes(pb, upload, '400x400')
    images.push({
      dataUrl: `data:${contentType};base64,${bytes.toString('base64')}`,
      note: upload.fileName,
    })
  }

  const prompt = `Eres editor de video inmobiliario. Recibís ${uploads.length} fotos de una propiedad.

Propiedad: ${property.title || 'sin título'} · ${property.location || 'sin ubicación'}
${property.price ? `Precio: ${property.price}\n` : ''}${property.bedrooms ? `Recámaras: ${property.bedrooms}\n` : ''}${property.bathrooms ? `Baños: ${property.bathrooms}\n` : ''}${property.area ? `Superficie: ${property.area}\n` : ''}${property.amenities ? `Amenidades: ${property.amenities}\n` : ''}
Tareas:
1. Etiquetá cada foto con el espacio que muestra (label, máx 4 palabras, en ${language}).
2. Anotá en notes lo vendible de esa foto (luz, terminados, vista), máx 18 palabras, en ${language}.
3. Ordená las fotos como un recorrido: fachada o exterior primero, después sociales (sala, comedor, cocina), luego privados (recámaras, baños) y cerrá con amenidades o vista.

Responde SOLO JSON:
{ "photos": [{ "index": number, "label": string, "notes": string, "order": number }] }

index es el número de la imagen (1 a ${uploads.length}) menos uno. order arranca en 0 y no se repite.`

  const parsed = await visionJson<{ photos?: VisionPhoto[] }>({ prompt, images })
  const rows = (parsed.photos || [])
    .map((row) => ({
      index: clampIndex(row.index, uploads.length),
      label: String(row.label || '').slice(0, 60),
      notes: String(row.notes || '').slice(0, 200),
      order: Number(row.order ?? 0),
    }))
    .sort((a, b) => a.order - b.order)

  const seen = new Set<number>()
  const unique = rows.filter((row) => {
    if (seen.has(row.index)) return false
    seen.add(row.index)
    return true
  })
  for (let i = 0; i < uploads.length; i++) {
    if (!seen.has(i)) unique.push({ index: i, label: '', notes: '', order: unique.length })
  }
  return unique.map((row, i) => ({ ...row, order: i }))
}

function clampIndex(value: unknown, total: number) {
  const n = Number(value)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(total - 1, Math.round(n)))
}

async function writeCopyVariants(opts: {
  property: PropertyInput
  language: string
  voiceKeys: string[]
  photos: RealEstateDraft['photos']
  durationSec: number
}) {
  const presets = COPY_VOICE_PRESETS.filter((preset) => opts.voiceKeys.includes(preset.key))
  const chosen = presets.length ? presets : COPY_VOICE_PRESETS.slice(0, 3)
  const tour = opts.photos
    .map((photo, i) => `${i + 1}. ${photo.label || 'espacio'} — ${photo.visionNotes || ''}`)
    .join('\n')

  const clipSec = nativeClipSec('ken_burns')
  const speechSec = Math.max(3.2, clipSec - SPEECH_TAIL_SEC)
  const wordsPerScene = Math.max(8, Math.round(speechSec * 2.8))
  const minWords = opts.photos.length * Math.max(7, Math.round(speechSec * 2.5))
  const maxWords = opts.photos.length * Math.round(speechSec * 3.1)
  const prompt = `Eres copywriter inmobiliario. Escribí ${chosen.length} variantes de guión hablado. Cada foto dura ${clipSec} segundos en pantalla; la locución de cada escena DEBE caber en ${speechSec} segundos (~${wordsPerScene} palabras). El video no se alarga para la voz. Duración objetivo del proyecto: ${opts.durationSec}s.

Propiedad:
- Título: ${opts.property.title}
- Ubicación: ${opts.property.location}
${opts.property.price ? `- Precio: ${opts.property.price}\n` : ''}${opts.property.bedrooms ? `- Recámaras: ${opts.property.bedrooms}\n` : ''}${opts.property.bathrooms ? `- Baños: ${opts.property.bathrooms}\n` : ''}${opts.property.area ? `- Superficie: ${opts.property.area}\n` : ''}${opts.property.amenities ? `- Amenidades: ${opts.property.amenities}\n` : ''}${opts.property.notes ? `- Notas del asesor: ${opts.property.notes}\n` : ''}
Recorrido de fotos (una escena por foto, en este orden):
${tour}

Variantes (una por voz):
${chosen.map((preset) => `- ${preset.key}: ${preset.label} — ${preset.note}`).join('\n')}

Reglas:
- Idioma: ${opts.language}
- Cada variante trae una escena por foto (${opts.photos.length} escenas), en el mismo orden.
- narration: ${Math.max(8, wordsPerScene - 3)} a ${wordsPerScene + 2} palabras por foto. Total ${minWords} a ${maxWords} palabras.
- onScreenTitle: máx 5 palabras.
- No inventes precios, medidas ni amenidades que no estén arriba.
- title: titular corto (máx 8 palabras). summary: 3 a 4 frases para la descripción del post.

Responde SOLO JSON:
{ "variants": [{ "key": string, "title": string, "summary": string, "scenes": [{ "narration": string, "onScreenTitle": string }] }] }`

  const parsed = await chatJson<{
    variants?: {
      key?: string
      title?: string
      summary?: string
      scenes?: { narration?: string; onScreenTitle?: string }[]
    }[]
  }>({ prompt, temperature: 0.5 })

  const variants: RealEstateDraft['copyVariants'] = []
  for (const preset of chosen) {
    const found =
      parsed.variants?.find((row) => row.key === preset.key) ||
      parsed.variants?.[variants.length]
    const scenes = (found?.scenes || []).map((scene, i) => ({
      narration: String(scene.narration || '').trim(),
      onScreenTitle: String(scene.onScreenTitle || opts.photos[i]?.label || '').trim(),
      photoUploadId: opts.photos[i]?.uploadId,
    }))
    const usable = scenes.filter((scene) => scene.narration)
    if (!usable.length) continue
    variants.push({
      key: preset.key,
      label: preset.label,
      title: String(found?.title || opts.property.title).slice(0, 200),
      summary: String(found?.summary || '').slice(0, 2000),
      narration: usable.map((scene) => scene.narration).join(' '),
      scenes: usable,
    })
  }
  if (!variants.length) throw new Error('El modelo no devolvió variantes de copy usables')
  return variants
}

function buildScenes(
  selected: RealEstateDraft['copyVariants'][number],
  photos: RealEstateDraft['photos'],
) {
  const fromCopy = (selected.scenes || []).filter((scene) => scene.narration.trim())
  if (fromCopy.length) {
    return fromCopy.map((scene, i) => {
      const photo = photos.find((row) => row.uploadId === scene.photoUploadId) || photos[i % photos.length]!
      return {
        narration: scene.narration,
        onScreenTitle: scene.onScreenTitle || photo.label,
        photoUploadId: photo.uploadId,
        label: photo.label || 'property tour',
      }
    })
  }
  // Sin escenas en el copy: reparto la narración entre las fotos.
  const chunks = splitSentences(selected.narration, photos.length)
  return photos.map((photo, i) => ({
    narration: chunks[i] || selected.narration,
    onScreenTitle: photo.label,
    photoUploadId: photo.uploadId,
    label: photo.label || 'property tour',
  }))
}

function splitSentences(text: string, parts: number) {
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean)
  if (parts <= 1) return [text]
  const perPart = Math.max(1, Math.ceil(sentences.length / parts))
  const out: string[] = []
  for (let i = 0; i < parts; i++) {
    out.push(sentences.slice(i * perPart, (i + 1) * perPart).join(' '))
  }
  return out.filter(Boolean)
}
