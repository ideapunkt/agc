import type PocketBase from 'pocketbase'
import { assertQuota } from './quotas'
import { randomSlug } from './util'
import {
  createAiVideoInput,
  createRealEstateInput,
  createSocialPostInput,
  createStockVideoInput,
  type CreateAiVideoInput,
  type CreateRealEstateInput,
  type CreateSocialPostInput,
  type CreateStockVideoInput,
} from './schemas'
import { getBrandLogo, getBrandLogoById } from './logos'
import { findVoice, resolveVoiceId } from './voices'
import { findMusic, DEFAULT_MUSIC_KEY } from './music'
import { findBumper, normalizeContactPhone, normalizeContactUrl, parseBumperLook, type BumperLook } from './branding'
import {
  DEFAULT_IMAGE_MODEL_KEY,
  findImageModel,
  isKenBurnsVideoModel,
  resolveAiVideoModel,
} from './models'
import { DEFAULT_STYLE_KEY, findVisualStyle } from './styles'
import { DEFAULT_DURATION_SEC, parseDurationSec } from './duration'
import { parseCaptionLook, type CaptionLook } from './captions'
import { findVideoLook, parseVideoLookKey, type VideoLookKey } from './looks'
import { createRecordingInput, type CreateRecordingInput } from './recording'
import { isMotionVisualMode, type VisualMode } from './templates'

type EnqueueOpts = { userId: string; accountId: string }

async function resolveLogo(
  pb: PocketBase,
  accountId: string,
  logo?: string,
  includeLogo?: boolean,
) {
  if (logo) {
    const found =
      (await getBrandLogo(pb, accountId, logo)) || (await getBrandLogoById(pb, accountId, logo))
    if (!found) throw new Error(`No existe el logo "${logo}" en tu catálogo.`)
    return found.key
  }
  if (includeLogo) {
    throw new Error('Elegí un logo del catálogo (logo=a) o dejá el video sin logo.')
  }
  return ''
}

function brandFields(input: { contact_url?: string; contact_phone?: string; bumper?: string }) {
  return {
    contact_url: normalizeContactUrl(input.contact_url),
    contact_phone: normalizeContactPhone(input.contact_phone),
    bumper: findBumper(input.bumper),
  }
}

function captionFields(input: { captionLook?: CaptionLook }) {
  return { captionLook: parseCaptionLook(input.captionLook) }
}

function bumperLookFields(input: { bumperLook?: BumperLook }) {
  if (!input.bumperLook) return {}
  return { bumperLook: parseBumperLook(input.bumperLook) }
}

function videoLookFields(input: { videoLook?: VideoLookKey | string }) {
  if (!input.videoLook) return {}
  return { videoLook: parseVideoLookKey(input.videoLook) }
}

function visualModeFields(input: { visualMode?: VisualMode }) {
  if (!input.visualMode) return {}
  return { visualMode: input.visualMode }
}

function progressSeed(mode: string, orientation: string, language: string, extra: string) {
  const now = new Date().toISOString()
  return {
    phase: 'queued',
    percent: 0,
    etaSec: mode === 'guided' ? 90 : 300,
    startedAt: now,
    updatedAt: now,
    message: mode === 'guided' ? 'En cola · modo guiado' : 'En cola · voz y render ~5-12 min',
    lines: [{ t: now, text: `queued ${mode} ${orientation} ${language} ${extra}` }],
  }
}

export async function enqueueStockVideo(
  pb: PocketBase,
  opts: EnqueueOpts,
  raw: CreateStockVideoInput,
) {
  const input = createStockVideoInput.parse(raw)
  await assertQuota(pb, opts.accountId)

  const language = input.language || 'es'
  const voice = resolveVoiceId(input.voice)
  const mode = input.mode || 'auto'
  const slug = randomSlug(12)
  const logoKey = await resolveLogo(pb, opts.accountId, input.logo, input.include_logo)
  const music = findMusic(input.music || DEFAULT_MUSIC_KEY)
  const brand = brandFields(input)
  const durationSec = parseDurationSec(input.duration_sec ?? DEFAULT_DURATION_SEC)
  const videoLook = findVideoLook(input.videoLook)
  const motionInput = isMotionVisualMode(input.visualMode)
  const uploadIds = motionInput ? input.upload_ids || [] : []
  const styleUploadId = motionInput ? input.style_upload_id : undefined
  const customLookId = motionInput && !styleUploadId ? input.custom_look_id : undefined
  const saveLookAs = styleUploadId ? input.save_look_as : undefined
  if (customLookId) {
    const look = await pb.collection('custom_looks').getOne(customLookId)
    if (String(look.account) !== opts.accountId) throw new Error('Ese look no es de esta cuenta.')
  }
  for (const uploadId of [...uploadIds, ...(styleUploadId ? [styleUploadId] : [])]) {
    const upload = await pb.collection('uploads').getOne(uploadId)
    if (String(upload.account) !== opts.accountId) {
      throw new Error('Upload no pertenece a esta cuenta.')
    }
  }

  const video = await pb.collection('videos').create({
    user: opts.userId,
    account: opts.accountId,
    kind: 'stock_video',
    prompt: input.prompt,
    source_url: '',
    orientation: input.orientation,
    language,
    voice_id: voice,
    music_id: music.key,
    slug,
    mode,
    logo_key: logoKey,
    review_gate: '',
    status: 'queued',
    stage: 'queued',
    duration_sec: durationSec,
    progress: progressSeed(
      mode,
      input.orientation,
      language,
      `voice=${findVoice(voice)?.key || voice} music=${music.key}${logoKey ? ` logo=${logoKey}` : ''} bumper=${brand.bumper} look=${videoLook.key} duration=${durationSec}s`,
    ),
  })

  for (let i = 0; i < uploadIds.length; i++) {
    await pb.collection('uploads').update(uploadIds[i]!, { video: video.id, sort_order: i })
  }
  if (styleUploadId) await pb.collection('uploads').update(styleUploadId, { video: video.id, sort_order: 99 })

  const job = await pb.collection('jobs').create({
    user: opts.userId,
    account: opts.accountId,
    video: video.id,
    type: 'produce_stock_video',
    payload: {
      kind: 'stock_video',
      prompt: input.prompt,
      orientation: input.orientation,
      language,
      voice,
      logo_key: logoKey,
      music_id: music.key,
      mode,
      target_duration_sec: durationSec,
      ...brand,
      ...captionFields(input),
      ...bumperLookFields(input),
      ...videoLookFields({ videoLook: videoLook.key }),
      ...visualModeFields(input),
      ...(uploadIds.length ? { upload_ids: uploadIds } : {}),
      ...(styleUploadId ? { style_upload_id: styleUploadId } : {}),
      ...(customLookId ? { custom_look_id: customLookId } : {}),
      ...(saveLookAs ? { save_look_as: saveLookAs } : {}),
      resume_from: 'start',
    },
    status: 'pending',
    attempts: 0,
    run_after: new Date().toISOString(),
  })

  return {
    job_id: job.id as string,
    video_id: video.id as string,
    slug: video.slug as string,
    kind: 'stock_video' as const,
    mode,
    logo_key: logoKey || null,
    voice_id: voice,
    music_id: music.key,
    status: 'pending' as const,
    stage: 'queued' as const,
  }
}

/** @deprecated alias */
export const enqueueNewsVideo = enqueueStockVideo

export async function enqueueAiVideo(
  pb: PocketBase,
  opts: EnqueueOpts,
  raw: CreateAiVideoInput,
) {
  const input = createAiVideoInput.parse({ ...raw, kind: 'ai_video' })
  await assertQuota(pb, opts.accountId)

  const language = input.language || 'es'
  const voice = resolveVoiceId(input.voice)
  const mode = input.mode || 'auto'
  const slug = randomSlug(12)
  const logoKey = await resolveLogo(pb, opts.accountId, input.logo, input.include_logo)
  const music = findMusic(input.music || DEFAULT_MUSIC_KEY)
  const imageModel = findImageModel(input.image_model || DEFAULT_IMAGE_MODEL_KEY).key
  const motion = input.motion || (isKenBurnsVideoModel(input.video_model) ? 'ken_burns' : 'animate')
  const person = (input.person || '').trim()
  const scenario = (input.scenario || '').trim()
  const avatarId = (input.avatar_id || '').trim()
  if (motion === 'presenter') {
    if (scenario.length < 8) throw new Error('Describí el escenario: lugar, ropa y fondo.')
    if (!avatarId && person.length < 8) {
      throw new Error('Describí a la persona o elegí un avatar guardado.')
    }
  }
  const videoModel = resolveAiVideoModel({ motion, video_model: input.video_model })
  const style = findVisualStyle(input.visual_style || DEFAULT_STYLE_KEY)
  const brand = brandFields(input)
  const durationSec = parseDurationSec(input.duration_sec ?? DEFAULT_DURATION_SEC)

  const video = await pb.collection('videos').create({
    user: opts.userId,
    account: opts.accountId,
    kind: 'ai_video',
    prompt: input.prompt,
    source_url: '',
    orientation: input.orientation,
    language,
    voice_id: voice,
    music_id: music.key,
    image_model: imageModel,
    video_model: videoModel,
    slug,
    mode,
    logo_key: logoKey,
    review_gate: '',
    status: 'queued',
    stage: 'queued',
    duration_sec: durationSec,
    progress: progressSeed(
      mode,
      input.orientation,
      language,
      `ai style=${style.key} image=${imageModel} motion=${motion} video=${videoModel} music=${music.key} bumper=${brand.bumper} duration=${durationSec}s`,
    ),
  })

  const job = await pb.collection('jobs').create({
    user: opts.userId,
    account: opts.accountId,
    video: video.id,
    type: 'produce_ai_video',
    payload: {
      kind: 'ai_video',
      prompt: input.prompt,
      orientation: input.orientation,
      language,
      voice,
      logo_key: logoKey,
      music_id: music.key,
      image_model: imageModel,
      video_model: videoModel,
      visual_style: style.key,
      motion,
      ...(motion === 'presenter'
        ? { person, scenario, ...(avatarId ? { avatar_id: avatarId } : {}) }
        : {}),
      mode,
      target_duration_sec: durationSec,
      ...brand,
      ...captionFields(input),
      ...bumperLookFields(input),
      resume_from: 'start',
    },
    status: 'pending',
    attempts: 0,
    run_after: new Date().toISOString(),
  })

  return {
    job_id: job.id as string,
    video_id: video.id as string,
    slug: video.slug as string,
    kind: 'ai_video' as const,
    mode,
    image_model: imageModel,
    video_model: videoModel,
    visual_style: style.key,
    motion,
    status: 'pending' as const,
    stage: 'queued' as const,
  }
}

export async function enqueueRealEstate(
  pb: PocketBase,
  opts: EnqueueOpts,
  raw: CreateRealEstateInput,
) {
  const input = createRealEstateInput.parse({ ...raw, kind: 'real_estate' })
  await assertQuota(pb, opts.accountId)

  const language = input.language || 'es'
  const voice = resolveVoiceId(input.voice)
  const mode = input.mode || 'guided'
  const orientation = input.orientation || 'vertical'
  const slug = randomSlug(12)
  const logoKey = await resolveLogo(pb, opts.accountId, input.logo)
  const music = findMusic(input.music || 'real_estate')
  const brand = brandFields(input)
  const durationSec = parseDurationSec(input.duration_sec ?? DEFAULT_DURATION_SEC)

  for (const uploadId of input.upload_ids) {
    const upload = await pb.collection('uploads').getOne(uploadId)
    if (String(upload.account) !== opts.accountId) {
      throw new Error('Upload no pertenece a esta cuenta.')
    }
  }

  const video = await pb.collection('videos').create({
    user: opts.userId,
    account: opts.accountId,
    kind: 'real_estate',
    prompt: `${input.property.title} · ${input.property.location}`,
    property: input.property,
    source_url: '',
    orientation,
    language,
    voice_id: voice,
    music_id: music.key,
    slug,
    mode,
    logo_key: logoKey,
    review_gate: '',
    status: 'queued',
    stage: 'queued',
    duration_sec: durationSec,
    progress: progressSeed(
      mode,
      orientation,
      language,
      `real_estate photos=${input.upload_ids.length} bumper=${brand.bumper} duration=${durationSec}s`,
    ),
  })

  for (let i = 0; i < input.upload_ids.length; i++) {
    await pb.collection('uploads').update(input.upload_ids[i]!, {
      video: video.id,
      sort_order: i,
    })
  }

  const job = await pb.collection('jobs').create({
    user: opts.userId,
    account: opts.accountId,
    video: video.id,
    type: 'produce_real_estate',
    payload: {
      kind: 'real_estate',
      orientation,
      language,
      voice,
      logo_key: logoKey,
      music_id: music.key,
      mode,
      property: input.property,
      upload_ids: input.upload_ids,
      target_duration_sec: durationSec,
      ...brand,
      ...captionFields(input),
      ...bumperLookFields(input),
      resume_from: 'start',
    },
    status: 'pending',
    attempts: 0,
    run_after: new Date().toISOString(),
  })

  return {
    job_id: job.id as string,
    video_id: video.id as string,
    slug: video.slug as string,
    kind: 'real_estate' as const,
    mode,
    status: 'pending' as const,
    stage: 'queued' as const,
  }
}

export async function enqueueSocialPost(
  pb: PocketBase,
  opts: EnqueueOpts,
  raw: CreateSocialPostInput,
) {
  const input = createSocialPostInput.parse({ ...raw, kind: 'social_post' })
  await assertQuota(pb, opts.accountId)

  const language = input.language || 'es'
  const mode = input.mode || 'guided'
  const slug = randomSlug(12)
  const logoKey = await resolveLogo(pb, opts.accountId, input.logo)
  const brand = {
    contact_url: normalizeContactUrl(input.contact_url),
    contact_phone: normalizeContactPhone(input.contact_phone),
  }

  const video = await pb.collection('videos').create({
    user: opts.userId,
    account: opts.accountId,
    kind: 'social_post',
    prompt: input.prompt,
    post_spec: {
      format: input.format,
      postType: input.postType,
      carouselKind: input.carouselKind || '',
      upload_ids: input.upload_ids || [],
      design: input.design || 'auto',
    },
    source_url: '',
    orientation: 'vertical',
    language,
    voice_id: '',
    music_id: 'none',
    slug,
    mode,
    logo_key: logoKey,
    review_gate: '',
    status: 'queued',
    stage: 'queued',
    progress: progressSeed(mode, 'post', language, `${input.format} ${input.postType}`),
  })

  if (input.upload_ids?.length) {
    for (let i = 0; i < input.upload_ids.length; i++) {
      await pb.collection('uploads').update(input.upload_ids[i]!, {
        video: video.id,
        sort_order: i,
      })
    }
  }

  const job = await pb.collection('jobs').create({
    user: opts.userId,
    account: opts.accountId,
    video: video.id,
    type: 'produce_social_post',
    payload: {
      kind: 'social_post',
      prompt: input.prompt,
      format: input.format,
      postType: input.postType,
      carouselKind: input.carouselKind,
      language,
      logo_key: logoKey,
      mode,
      upload_ids: input.upload_ids || [],
      design: input.design || 'auto',
      ...brand,
      resume_from: 'start',
    },
    status: 'pending',
    attempts: 0,
    run_after: new Date().toISOString(),
  })

  return {
    job_id: job.id as string,
    video_id: video.id as string,
    slug: video.slug as string,
    kind: 'social_post' as const,
    mode,
    status: 'pending' as const,
    stage: 'queued' as const,
  }
}

/** Grabación subida por el usuario (9.6): se transcribe, se planifican gráficos y se pausa en `overlays` para revisar. */
export async function enqueueRecording(pb: PocketBase, opts: EnqueueOpts, raw: CreateRecordingInput) {
  const input = createRecordingInput.parse(raw)
  await assertQuota(pb, opts.accountId)
  const upload = await pb.collection('uploads').getOne(input.upload_id)
  if (String(upload.account) !== opts.accountId) throw new Error('La grabación no pertenece a esta cuenta.')
  const language = input.language || 'es'
  const slug = randomSlug(12)
  const look = parseVideoLookKey(input.video_look)
  const video = await pb.collection('videos').create({
    user: opts.userId,
    account: opts.accountId,
    kind: 'recording',
    prompt: (input.title || '').slice(0, 300),
    source_url: '',
    orientation: input.orientation,
    language,
    voice_id: '',
    music_id: 'none',
    slug,
    mode: 'guided',
    review_gate: '',
    status: 'queued',
    stage: 'queued',
    manifest: { videoLook: look, ...(input.caption_look ? { captionLook: input.caption_look } : {}) },
    progress: progressSeed('guided', input.orientation, language, 'recording'),
  })
  await pb.collection('uploads').update(input.upload_id, { video: video.id, sort_order: 0 })
  const job = await pb.collection('jobs').create({
    user: opts.userId,
    account: opts.accountId,
    video: video.id,
    type: 'produce_recording',
    payload: {
      kind: 'recording',
      upload_id: input.upload_id,
      title: input.title || '',
      language,
      orientation: input.orientation,
      video_look: look,
      resume_from: 'start',
    },
    status: 'pending',
    attempts: 0,
    run_after: new Date().toISOString(),
  })
  return {
    job_id: job.id as string,
    video_id: video.id as string,
    slug: video.slug as string,
    kind: 'recording' as const,
    mode: 'guided' as const,
    status: 'pending' as const,
    stage: 'queued' as const,
  }
}
