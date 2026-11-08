import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type PocketBase from 'pocketbase'
import {
  COPY_VOICE_PRESETS,
  fetchUploadBytes,
  listVideoUploads,
  realEstateDraftSchema,
  includedTourPhotos,
  tourZoneOutline,
  zoneLabel,
  REAL_ESTATE_ZONE_KEYS,
  assertTourCast,
  realEstateTourDurationSec,
  nativeClipSec,
  SPEECH_TAIL_SEC,
  REAL_ESTATE_MAX_TOUR_PHOTOS,
  type PropertyInput,
  type ProductionProgress,
  type AreaDraft,
  type RealEstateDraft,
  type UploadRow,
  resolveBumperLook,
  resolveVideoLook,
  sortPhotosByZone,
  resumeWithoutCaptionMaster,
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
import { analyzeArea, areaMapZoom, downloadAreaMap, AREA_MAP_FILE } from './area.js'
import { voiceAndRender, type RenderableScene } from './voice-render.js'
import { resolveCaptionLook, restyleCaptionsIfRequested } from './restyle-captions.js'

type VisionPhoto = { index: number; label: string; notes: string; redundant: boolean; zone?: string }

/** fotos + ficha → elenco humano → visión → copy de la casa → slideshow. */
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
    resume_from?: 'start' | 'photos' | 'copy' | 'tts' | 'captions'
    target_duration_sec?: number
    captionLook?: unknown
    bumperLook?: unknown
    videoLook?: unknown
    assemble?: 'remotion' | 'ffmpeg'
  }
  const orientation = (payload.orientation || video.orientation || 'vertical') as
    | 'horizontal'
    | 'vertical'
  const language = String(payload.language || video.language || 'es')
  const voice = String(payload.voice || video.voice_id || '')
  const logoKey = String(payload.logo_key || video.logo_key || '').trim().toLowerCase()
  const musicId = String(payload.music_id || video.music_id || 'real_estate')
  const mode = (payload.mode || video.mode || 'guided') as 'auto' | 'guided'
  let resumeFrom = payload.resume_from || 'start'
  const property = (payload.property || video.property || {}) as PropertyInput
  const bumper = String(payload.bumper || video.bumper || 'out')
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
  if (resumeFrom === 'captions') {
    resumeFrom = resumeWithoutCaptionMaster(video) as typeof resumeFrom
  }
  const brand = mergeProjectBrand(await resolveBrand(pb, video, logoKey, publicDir), payload)
  const bumperLook = resolveBumperLook(video, payload, brand.bumperLook)
  const uploads = await listVideoUploads(pb, videoId)
  if (!uploads.length) throw new Error('Este proyecto no tiene fotos cargadas')
  const uploadById = new Map(uploads.map((row) => [row.id, row]))

  let draft: RealEstateDraft =
    resumeFrom !== 'start' && video.draft
      ? realEstateDraftSchema.parse(video.draft)
      : seedDraft({ uploads, existing: video.draft, language, property, captionLook, bumperLook, bumper })

  if (resumeFrom === 'start') {
    draft.targetDurationSec = realEstateTourDurationSec(
      includedTourPhotos(draft.photos).length,
      bumper,
    )
    if (mode === 'auto') {
      const included = includedTourPhotos(draft.photos)
      if (included.length > REAL_ESTATE_MAX_TOUR_PHOTOS) {
        const keep = new Set(
          included.slice(0, REAL_ESTATE_MAX_TOUR_PHOTOS).map((photo) => photo.uploadId),
        )
        draft.photos = draft.photos.map((photo) => ({
          ...photo,
          included: keep.has(photo.uploadId) ? photo.included !== false : false,
        }))
        draft.targetDurationSec = realEstateTourDurationSec(
          REAL_ESTATE_MAX_TOUR_PHOTOS,
          bumper,
        )
      }
    }
    await pb.collection('videos').update(videoId, {
      draft,
      duration_sec: draft.targetDurationSec,
    })
    await log({
      status: 'photos',
      phase: 'photos',
      percent: 6,
      etaSec: 20,
      message: mode === 'guided' ? 'Elenco listo para curar' : 'Armando elenco',
      line: `cast · ${draft.photos.length} fotos · orden de carga`,
    })
    if (mode === 'guided') {
      await pauseReview(pb, job.id, videoId, 'photo_order')
      return { paused: true, gate: 'photo_order' }
    }
  }

  if (resumeFrom === 'start' || resumeFrom === 'photos') {
    const included = assertTourCast(draft.photos)
    const pending = included.filter((photo) => !photo.visionNotes.trim())
    if (pending.length) {
      await log({
        status: 'photos',
        phase: 'photos',
        percent: 10,
        etaSec: pending.length * 6 + 20,
        message: 'Leyendo las fotos del elenco',
        line: `vision · ${pending.length} fotos`,
      })
      const described = await describePhotos(pending, uploads, property, language, pb)
      const byUpload = new Map(described.map((row) => [row.uploadId, row]))
      draft.photos = draft.photos.map((photo) => {
        const next = byUpload.get(photo.uploadId)
        if (!next) return photo
        return {
          ...photo,
          label: photo.label.trim() || next.label,
          // El humano manda: la zona sugerida solo llena las fotos aún sin zona.
          zone: photo.zone && photo.zone !== 'other' ? photo.zone : next.zone,
          visionNotes: next.notes,
          redundant: next.redundant,
        }
      })
      await ledger(pb, video.user, videoId, 'openrouter', 1, {
        step: 'vision',
        photos: pending.length,
      })
    }
    // Sin humano (modo auto) la visión ordena por zona; en guiado manda el orden que dejó la persona.
    if (mode === 'auto') draft.photos = sortPhotosByZone(draft.photos)
    draft.targetDurationSec = realEstateTourDurationSec(includedTourPhotos(draft.photos).length, bumper)
    await pb.collection('videos').update(videoId, {
      draft,
      duration_sec: draft.targetDurationSec,
    })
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
      message: 'Fotos descritas',
      line: `elenco ${included.map((p) => p.label || 'foto').join(' → ').slice(0, 160)}`,
    })
    if (mode === 'guided') {
      await pauseReview(pb, job.id, videoId, 'photo_order')
      return { paused: true, gate: 'photo_order' }
    }
  }

  if (resumeFrom !== 'tts') {
    const included = assertTourCast(draft.photos)
    const durationSec = realEstateTourDurationSec(included.length, bumper)
    await log({
      status: 'copy',
      phase: 'copy',
      percent: 24,
      etaSec: 40,
      message: 'Escribiendo variantes de copy',
      line: `copy · ${voiceKeys.join(', ')} · ${included.length} fotos · ${durationSec}s`,
    })
    draft.targetDurationSec = durationSec
    draft.copyVariants = await writeCopyVariants({
      property,
      language,
      voiceKeys,
      photos: included,
      durationSec,
    })
    if (!draft.area) {
      // Zona: puntos de interés reales cerca del pin. Si Mapbox falla, el video sale sin esa escena.
      try {
        const area = await analyzeArea(property, language)
        if (area) {
          draft.area = area
          await ledger(pb, video.user, videoId, 'openrouter', 1, { step: 'area', pois: area.pois.length })
          await log({ phase: 'copy', message: 'Zona analizada', line: `area · ${area.pois.length} puntos de interés` })
        }
      } catch (err) {
        await log({ phase: 'copy', message: 'Sin análisis de zona', line: `area skipped · ${err instanceof Error ? err.message : err}` })
      }
    }
    if (!draft.selectedCopyKey) draft.selectedCopyKey = draft.copyVariants[0]?.key
    const selected = draft.copyVariants.find((row) => row.key === draft.selectedCopyKey)
    draft.title = selected?.title || draft.title || property.title
    draft.summary = selected?.summary || draft.summary
    draft.captionLook = draft.captionLook || captionLook
    await ledger(pb, video.user, videoId, 'openrouter', 1, { step: 'copy', voices: voiceKeys })
    await pb.collection('videos').update(videoId, {
      draft,
      duration_sec: durationSec,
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
  const photos = includedTourPhotos(draft.photos)
  if (!photos.length) throw new Error('No hay fotos en el recorrido')

  const scenes = buildScenes(selected, photos)
  const specsData = propertySpecsData(property, selected.title || property.title, language)
  const clipSec = nativeClipSec('ken_burns')
  const videoLook = resolveVideoLook(video, payload)
  const areaScenes: RenderableScene[] =
    draft.area && draft.area.narration.trim() && payload.assemble !== 'ffmpeg'
      ? [areaScene(draft.area, orientation, language, publicDir)]
      : []
  draft.scenes = scenes.map((scene) => ({
    narration: scene.narration,
    onScreenTitle: scene.onScreenTitle,
    photoUploadId: scene.photoUploadId,
    visualQuery: 'property tour',
  }))
  await pb.collection('videos').update(videoId, { draft })

  draft.captionLook = draft.captionLook || captionLook
  draft.bumperLook = draft.bumperLook || bumperLook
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
    targetDurationSec: draft.targetDurationSec,
    title: selected.title || property.title,
    summary: selected.summary || draft.summary || '',
    sourceDomain: '',
    prompt: `${property.title} · ${property.location}`,
    captionLook: draft.captionLook || captionLook,
    bumperLook: draft.bumperLook || bumperLook,
    defaultClipSec: clipSec,
    // Montaje Remotion: tarjetas animadas sobre las fotos. `assemble: 'ffmpeg'` conserva el slideshow simple.
    assemble: payload.assemble === 'ffmpeg' ? 'ffmpeg' : 'remotion',
    visualMode: payload.assemble === 'ffmpeg' ? undefined : 'motion',
    videoLook: videoLook.key,
    // Acento azul propio de inmobiliaria (el del look 'news' es café).
    themeOverride: { accent: REAL_ESTATE_ACCENT, surface: {} },
    scenes: [...scenes.map((scene, sceneIndex) => ({
      narration: scene.narration,
      onScreenTitle: scene.onScreenTitle,
      visualQuery: scene.label,
      ...(sceneIndex === 0 && specsData && payload.assemble !== 'ffmpeg'
        ? {
            motion: { type: 'property_specs', label: '', data: specsData },
            minPictureSec: clipSec,
          }
        : {}),
      resolveMedia: async (index: number) => {
        const upload = uploadById.get(scene.photoUploadId)
        if (!upload) throw new Error(`Falta la foto de la escena ${index + 1}`)
        const { bytes } = await fetchUploadBytes(pb, upload, '1200x1200')
        const file = `photo-${index}.jpg`
        await writeFile(join(publicDir, file), bytes)
        return { imageSrc: file }
      },
    })), ...areaScenes],
  })
  return { paused: false }
}

function seedDraft(opts: {
  uploads: UploadRow[]
  existing: unknown
  language: string
  property: PropertyInput
  captionLook: RealEstateDraft['captionLook']
  bumperLook: RealEstateDraft['bumperLook']
  bumper: string
}): RealEstateDraft {
  const previous = realEstateDraftSchema.safeParse(opts.existing)
  const prior = previous.success ? previous.data.photos : []
  const byId = new Map(prior.map((photo) => [photo.uploadId, photo]))
  const photos: RealEstateDraft['photos'] = opts.uploads.map((upload, i) => {
    const existing = byId.get(upload.id)
    if (existing) return { ...existing, fileName: upload.fileName, order: existing.order }
    return {
      uploadId: upload.id,
      label: upload.label || '',
      order: i,
      visionNotes: upload.visionNotes || '',
      fileName: upload.fileName || '',
      included: true,
      redundant: false,
      zone: 'other',
    }
  })
  photos.sort((a, b) => a.order - b.order)
  photos.forEach((photo, i) => {
    photo.order = i
  })
  return {
    title: opts.property.title || (previous.success ? previous.data.title : ''),
    summary: opts.property.notes || (previous.success ? previous.data.summary : ''),
    language: opts.language,
    targetDurationSec: realEstateTourDurationSec(includedTourPhotos(photos).length, opts.bumper),
    photos,
    copyVariants: previous.success ? previous.data.copyVariants : [],
    selectedCopyKey: previous.success ? previous.data.selectedCopyKey : undefined,
    captionLook: opts.captionLook,
    bumperLook: opts.bumperLook,
  }
}

/** Visión: describe lo visible. No reordena ni escribe locución. */
async function describePhotos(
  pending: RealEstateDraft['photos'],
  uploads: UploadRow[],
  property: PropertyInput,
  language: string,
  pb: PocketBase,
): Promise<{ uploadId: string; label: string; notes: string; redundant: boolean; zone: RealEstateDraft['photos'][number]['zone'] }[]> {
  const uploadById = new Map(uploads.map((row) => [row.id, row]))
  const images: { dataUrl: string; note?: string }[] = []
  for (const photo of pending) {
    const upload = uploadById.get(photo.uploadId)
    if (!upload) continue
    const { bytes, contentType } = await fetchUploadBytes(pb, upload, '1200x1200')
    images.push({
      dataUrl: `data:${contentType};base64,${bytes.toString('base64')}`,
      note: `${images.length}. ${upload.fileName}${photo.label ? ` · ${photo.label}` : ''}`,
    })
  }
  if (!images.length) return []

  const prompt = `Eres editor de video inmobiliario. Recibís ${images.length} fotos YA elegidas por un humano, en el orden del recorrido. NO las reordenes.

Propiedad (ficha; no inventes cuartos de más):
${property.title || 'sin título'} · ${property.location || 'sin ubicación'}
${property.price ? `Precio: ${property.price}\n` : ''}${property.bedrooms ? `Recámaras: ${property.bedrooms}\n` : ''}${property.bathrooms ? `Baños: ${property.bathrooms}\n` : ''}${property.area ? `Superficie: ${property.area}\n` : ''}${property.amenities ? `Amenidades: ${property.amenities}\n` : ''}${property.levels ? `Niveles: ${property.levels}\n` : ''}
Tareas, en ${language}:
1. label: el espacio que se VE (máx 4 palabras). Ej. "Cocina", "Fachada", "Recámara".
2. notes: lo visible y vendible (luz, materiales, vista). Máx 28 palabras. NO es locución de venta.
3. redundant: true si es el mismo espacio que otra foto de este lote (otro ángulo).
4. zone: dónde está el espacio dentro de la casa. Solo una de: ${REAL_ESTATE_ZONE_KEYS.join(', ')}.
   exterior = fachada, jardín, cochera; ground = planta baja (sala, cocina, comedor); upper = planta alta (recámaras, baños de arriba); roof = azotea o terraza; amenities = alberca, gimnasio, áreas comunes; other = no se sabe.${property.levels === '1' ? ' La casa tiene un solo nivel: no uses upper.' : ''}

Responde SOLO JSON:
{ "photos": [{ "index": number, "label": string, "notes": string, "redundant": boolean, "zone": string }] }

index es 0-based según el orden de las imágenes enviadas.`

  const parsed = await visionJson<{ photos?: VisionPhoto[] }>({ prompt, images })
  const byIndex = new Map(
    (parsed.photos || []).map((row) => [clampIndex(row.index, pending.length), row]),
  )
  return pending.map((photo, i) => {
    const row = byIndex.get(i)
    return {
      uploadId: photo.uploadId,
      label: String(row?.label || photo.label || 'Espacio').slice(0, 60),
      notes: String(row?.notes || 'Espacio de la propiedad').slice(0, 280),
      redundant: Boolean(row?.redundant),
      zone: ((REAL_ESTATE_ZONE_KEYS as readonly string[]).includes(String(row?.zone))
        ? row?.zone
        : 'other') as RealEstateDraft['photos'][number]['zone'],
    }
  })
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
    .map((photo, i) => {
      const extra = photo.redundant ? ' (ángulo repetido)' : ''
      const zone = photo.zone && photo.zone !== 'other' ? ` [${zoneLabel(photo.zone)}]` : ''
      return `${i + 1}. ${photo.label || 'espacio'}${zone}${extra} — ${photo.visionNotes || ''}`
    })
    .join('\n')
  const outline = tourZoneOutline(opts.photos)

  const clipSec = nativeClipSec('ken_burns')
  const speechSec = Math.max(3.2, clipSec - SPEECH_TAIL_SEC)
  const wordsPerScene = Math.max(8, Math.round(speechSec * 2.8))
  const minWords = Math.max(40, opts.photos.length * 8)
  const maxWords = opts.photos.length * wordsPerScene
  const prompt = `Eres copywriter inmobiliario. Escribí ${chosen.length} variantes de un GUION DE LA CASA, no un inventario de fotos.

Cada foto del elenco está ${clipSec} segundos en pantalla. La locución de cada fragmento DEBE caber en ${speechSec} segundos (~${wordsPerScene} palabras). El video dura ~${opts.durationSec}s porque hay ${opts.photos.length} fotos con sentido, no por el volumen crudo de uploads.

Propiedad (fuente de verdad para números; no inventes):
- Título: ${opts.property.title}
- Ubicación: ${opts.property.location}
${opts.property.price ? `- Precio: ${opts.property.price}\n` : ''}${opts.property.bedrooms ? `- Recámaras: ${opts.property.bedrooms}\n` : ''}${opts.property.bathrooms ? `- Baños: ${opts.property.bathrooms}\n` : ''}${opts.property.area ? `- Superficie: ${opts.property.area}\n` : ''}${opts.property.amenities ? `- Amenidades: ${opts.property.amenities}\n` : ''}${opts.property.notes ? `- Notas del asesor: ${opts.property.notes}\n` : ''}
${opts.property.levels ? `- Niveles: ${opts.property.levels}\n` : ''}${outline ? `\nEstructura del recorrido (así lo ve el espectador): ${outline}\n` : ''}
Fotos del elenco, en este orden (evidencia visual, no checklist):
${tour}

Variantes (una por voz):
${chosen.map((preset) => `- ${preset.key}: ${preset.label} — ${preset.note}`).join('\n')}

Reglas:
- Idioma: ${opts.language}
- Contá la propiedad: ubicación, planta social, privados COMO CONJUNTO, amenidades, cierre.
- Recámaras y baños se mencionan por el dato de la ficha. Una foto de baño basta para decir "tres baños". No recorra cada recámara ni cada baño.
- El corte foto/texto es aproximado: podés mencionar los baños mientras se ve una recámara.
- Respeta la estructura: al cambiar de zona (por ejemplo de planta baja a planta alta) haz una transición natural en el fragmento de la primera foto de la nueva zona. Solo menciona niveles que existan en la ficha.
- NO escribas "esta recámara", "el segundo baño", "otro baño idéntico".
- Exactamente ${opts.photos.length} fragmentos (uno por foto, mismo orden). Algunos pueden ser puentes cortos; juntos suenan a un solo guion.
- narration por fragmento: 6 a ${wordsPerScene + 2} palabras. Total ${minWords} a ${maxWords} palabras.
- onScreenTitle: máx 5 palabras, el espacio de ESA foto.
- title: titular corto (máx 8 palabras). summary: 3 a 4 frases para el post.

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
    const scenes = opts.photos.map((photo, i) => {
      const scene = found?.scenes?.[i]
      return {
        narration: String(scene?.narration || '').trim(),
        onScreenTitle: String(scene?.onScreenTitle || photo.label || '').trim(),
        photoUploadId: photo.uploadId,
      }
    })
    const usable = scenes.filter((scene) => scene.narration)
    if (!usable.length) continue
    variants.push({
      key: preset.key,
      label: preset.label,
      title: String(found?.title || opts.property.title).slice(0, 200),
      summary: String(found?.summary || '').slice(0, 2000),
      narration: scenes.map((scene) => scene.narration).filter(Boolean).join(' '),
      scenes,
    })
  }
  if (!variants.length) throw new Error('El modelo no devolvió variantes de copy usables')
  return variants
}

function buildScenes(
  selected: RealEstateDraft['copyVariants'][number],
  photos: RealEstateDraft['photos'],
) {
  const fromCopy = (selected.scenes || []).filter((scene) => scene.photoUploadId || scene.narration.trim())
  if (fromCopy.length) {
    return photos.map((photo, i) => {
      const scene =
        fromCopy.find((row) => row.photoUploadId === photo.uploadId) || fromCopy[i]
      return {
        narration: scene?.narration || photo.label || '',
        onScreenTitle: scene?.onScreenTitle || photo.label,
        photoUploadId: photo.uploadId,
        label: photo.label || 'property tour',
      }
    })
  }
  const chunks = splitSentences(selected.narration, photos.length)
  return photos.map((photo, i) => ({
    narration: chunks[i] || '',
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

const SPEC_LABELS: Record<string, Record<'beds' | 'baths' | 'area' | 'levels', string>> = {
  es: { beds: 'Recámaras', baths: 'Baños', area: 'Superficie', levels: 'Niveles' },
  en: { beds: 'Bedrooms', baths: 'Baths', area: 'Area', levels: 'Levels' },
}

/** Datos de la ficha animada de la portada; null si la ficha no trae nada que mostrar. */
function propertySpecsData(property: PropertyInput, title: string, language: string) {
  const labels = SPEC_LABELS[language.slice(0, 2)] ?? SPEC_LABELS.es!
  const raw: { kind: 'beds' | 'baths' | 'area' | 'levels'; value?: string }[] = [
    { kind: 'beds', value: property.bedrooms },
    { kind: 'baths', value: property.bathrooms },
    { kind: 'area', value: property.area },
    { kind: 'levels', value: property.levels },
  ]
  const items = raw
    .filter((row) => row.value?.trim())
    .map((row) => ({ kind: row.kind, value: row.value!.trim(), label: labels[row.kind] }))
  const price = property.price?.trim() || ''
  if (!items.length && !price) return null
  return { title, location: property.location || '', price, items }
}

const REAL_ESTATE_ACCENT = '#1f6fd6'

const MAP_LABELS: Record<string, { heading: string; walk: string; drive: string; min: string }> = {
  es: { heading: 'La zona', walk: 'a pie', drive: 'en auto', min: 'min' },
  en: { heading: 'The area', walk: 'walking', drive: 'by car', min: 'min' },
}

/** Escena final de la zona: mapa animado con los puntos de interés y su locución. */
function areaScene(
  area: AreaDraft,
  orientation: 'horizontal' | 'vertical',
  language: string,
  publicDir: string,
): RenderableScene {
  const labels = MAP_LABELS[language.slice(0, 2)] ?? MAP_LABELS.es!
  const zoom = areaMapZoom(area, orientation)
  return {
    narration: area.narration.trim(),
    onScreenTitle: labels.heading,
    visualQuery: 'area map',
    motion: {
      type: 'area_map',
      label: labels.heading,
      data: {
        heading: labels.heading,
        walkLabel: labels.walk,
        driveLabel: labels.drive,
        minLabel: labels.min,
        mapSrc: AREA_MAP_FILE,
        zoom,
        lat: area.lat,
        lng: area.lng,
        pois: area.pois,
      },
    },
    minPictureSec: 9,
    resolveMedia: async () => {
      await downloadAreaMap({ area, zoom, publicDir })
      return {}
    },
  }
}
