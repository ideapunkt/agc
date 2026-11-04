import { existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import type PocketBase from 'pocketbase'
import {
  assetsDraftSchema,
  videoDraftSchema,
  type SceneType,
  isMotionVisualMode,
  MAX_AI_SCENES,
  countWords,
  resumeWithoutCaptionMaster,
  findStockCandidates,
  STOCK_CHOICES,
  type AssetsDraft,
  type ProductionProgress,
  type VideoDraft,
  parseDurationSec,
  nativeClipSec,
  resolveBumperLook,
  parseVisualMode,
  getUpload,
  getCustomLook,
  createCustomLook,
  type ThemeOverride,
  fetchUploadBytes,
  resolveVideoLook,
} from '@agc/shared'
import { rewriteStockScene, writeScript } from './script.js'
import { generateImage } from './openrouter.js'
import { BACKGROUND_SCENE_TYPES, normalizeMotionScene, rewriteMotionScene, writeMotionScript } from './script-motion.js'
import { themeFromImage } from './theme-from-image.js'
import { describeImages, toVisionDataUrl, type ImageNote } from './image-notes.js'
import { brollClipCount } from './broll.js'
import { downloadStockClip } from './stock.js'
import {
  createLogger,
  ledger,
  pauseReview,
  mergeProjectBrand,
  prepareWorkDir,
  resolveBrand,
  withProgressHeartbeat,
  jobRunSignal,
  type JobRow,
  type ProduceResult,
} from './common.js'
import { voiceAndRender } from './voice-render.js'
import { resolveCaptionLook, restyleCaptionsIfRequested } from './restyle-captions.js'

/** prompt → guión → clips de stock → voz + música → render. */
export async function produceVideo(pb: PocketBase, job: JobRow): Promise<ProduceResult> {
  const videoId = String(job.video || '')
  if (!videoId) throw new Error('Job sin video asociado')
  const video = await pb.collection('videos').getOne(videoId)
  const payload = (job.payload ?? {}) as {
    prompt?: string
    orientation?: 'horizontal' | 'vertical'
    language?: string
    voice?: string
    logo_key?: string
    music_id?: string
    contact_url?: string
    contact_phone?: string
    bumper?: string
    mode?: 'auto' | 'guided'
    resume_from?: 'start' | 'assets' | 'tts' | 'captions' | 'scene'
    regen_scene?: number
    regen_hint?: string
    assemble?: 'remotion' | 'ffmpeg'
    target_duration_sec?: number
    captionLook?: unknown
    bumperLook?: unknown
    videoLook?: unknown
    visualMode?: unknown
    image_model?: string
    upload_ids?: unknown
    style_upload_id?: unknown
    custom_look_id?: unknown
    save_look_as?: unknown
  }
  const prompt = String(payload.prompt || video.prompt || '').trim()
  if (!prompt) throw new Error('Este proyecto no tiene prompt')
  const orientation = (payload.orientation || video.orientation) as 'horizontal' | 'vertical'
  const language = String(payload.language || video.language || 'es')
  const voice = String(payload.voice || video.voice_id || '')
  const logoKey = String(payload.logo_key || video.logo_key || '').trim().toLowerCase()
  const musicId = String(payload.music_id || video.music_id || '')
  const mode = (payload.mode || video.mode || 'auto') as 'auto' | 'guided'
  let resumeFrom = payload.resume_from || 'start'
  const durationSec = parseDurationSec(
    payload.target_duration_sec ?? (video.draft as VideoDraft | undefined)?.targetDurationSec,
  )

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
  const videoLook = resolveVideoLook(video, payload)
  const visualMode = parseVisualMode(payload.visualMode)
  const motionMode = isMotionVisualMode(visualMode)
  const aiImages = visualMode === 'motion_ai'
  let themeOverride: ThemeOverride | null = null
  const accountId = String(video.account || '')
  if (motionMode && typeof payload.custom_look_id === 'string' && payload.custom_look_id && accountId) {
    // Si el look se borró o renombró mientras el video esperaba turno, sigue con el look base.
    themeOverride = await getCustomLook(pb, accountId, payload.custom_look_id)
      .then((row) => row.theme)
      .catch((err) => {
        console.warn('look guardado no disponible; se usa el look base:', err instanceof Error ? err.message : err)
        return null
      })
  } else if (motionMode && typeof payload.style_upload_id === 'string' && payload.style_upload_id) {
    const upload = await getUpload(pb, payload.style_upload_id)
    const { bytes, contentType } = await fetchUploadBytes(pb, upload)
    themeOverride = await themeFromImage({ dataUrl: await toVisionDataUrl(bytes, contentType) })
    const saveAs = typeof payload.save_look_as === 'string' ? payload.save_look_as.trim() : ''
    if (themeOverride && saveAs && accountId) {
      // Guardar el look es un extra: si falla, el video sigue con el tema ya extraído.
      await createCustomLook(pb, {
        accountId,
        userId: String(video.user || ''),
        name: saveAs,
        theme: themeOverride,
      }).catch((err) => console.warn('no se pudo guardar el look propio:', err instanceof Error ? err.message : err))
    }
  }
  const imageFiles: string[] = []
  let imageNotes: ImageNote[] = []
  if (motionMode && Array.isArray(payload.upload_ids)) {
    const previews: { dataUrl: string; note?: string }[] = []
    for (const [i, id] of (payload.upload_ids as unknown[]).slice(0, 8).entries()) {
      const upload = await getUpload(pb, String(id))
      const { bytes, contentType } = await fetchUploadBytes(pb, upload)
      const ext = contentType.includes('png') ? 'png' : contentType.includes('webp') ? 'webp' : 'jpg'
      const name = `user-img-${i + 1}.${ext}`
      await writeFile(join(publicDir, name), bytes)
      imageFiles.push(name)
      // La visión recibe una versión reducida: más barata y rápida que el original.
      previews.push({ dataUrl: await toVisionDataUrl(bytes, contentType), note: name })
    }
    imageNotes = await describeImages({ images: previews, language: String(payload.language || video.language || 'es'), brief: String(payload.prompt || video.prompt || '') })
  }

    let draft: VideoDraft | AssetsDraft

    if (resumeFrom === 'scene' && video.draft) {
      // Regenerar una sola escena: se reescribe y se vuelve a pausar en el guión.
      const current = videoDraftSchema.parse(video.draft)
      const index = Number(payload.regen_scene)
      const target = current.scenes[index]
      if (!target) throw new Error(`No existe la escena ${index + 1}`)
      await log({
        status: 'script',
        phase: 'script',
        percent: 10,
        etaSec: 15,
        message: `Reescribiendo la escena ${index + 1}`,
        line: `openrouter · escena ${index + 1}${payload.regen_hint ? ` · ${String(payload.regen_hint).slice(0, 60)}` : ''}`,
      })
      if (!motionMode) {
        const stock = await rewriteStockScene({
          prompt,
          language,
          title: current.title,
          scenes: current.scenes.map((scene) => ({
            narration: scene.narration,
            visualQuery: scene.visualQuery,
            onScreenTitle: scene.onScreenTitle,
          })),
          index,
          hint: payload.regen_hint,
        })
        if (stock) {
          current.scenes[index] = { ...target, ...stock }
          await ledger(pb, video.user, videoId, 'openrouter', 1, { model: process.env.OPENROUTER_MODEL, scene: index })
        }
        await log({
          phase: 'script',
          percent: 16,
          etaSec: 5,
          message: stock ? `Escena ${index + 1} reescrita` : `No se pudo reescribir la escena ${index + 1}; queda como estaba`,
          line: stock ? `escena ${index + 1} → ${stock.visualQuery}` : `escena ${index + 1} sin cambios`,
        })
        await pb.collection('videos').update(videoId, { draft: current, progress: logger.snapshot() })
        await pauseReview(pb, job.id, videoId, 'script')
        return { paused: true, gate: 'script' }
      }
      const rewritten = await rewriteMotionScene({
        prompt,
        language,
        title: current.title,
        scenes: current.scenes.map((scene) => ({
          narration: scene.narration,
          type: (scene.type || 'title') as SceneType,
          label: scene.label || '',
          data: scene.data || {},
        })),
        index,
        hint: payload.regen_hint,
        imageFiles,
        imageNotes,
      })
      if (rewritten) {
        current.scenes[index] = {
          ...target,
          narration: rewritten.narration,
          type: rewritten.type,
          label: rewritten.label,
          data: rewritten.data,
          visualQuery: rewritten.label || rewritten.type,
          onScreenTitle: rewritten.label,
        }
        await ledger(pb, video.user, videoId, 'openrouter', 1, { model: process.env.OPENROUTER_MODEL, scene: index })
      }
      await log({
        phase: 'script',
        percent: 16,
        etaSec: 5,
        message: rewritten ? `Escena ${index + 1} reescrita` : `No se pudo reescribir la escena ${index + 1}; queda como estaba`,
        line: rewritten ? `escena ${index + 1} → ${rewritten.type}` : `escena ${index + 1} sin cambios`,
      })
      await pb.collection('videos').update(videoId, { draft: current, progress: logger.snapshot() })
      await pauseReview(pb, job.id, videoId, 'script')
      return { paused: true, gate: 'script' }
    }

    if (resumeFrom === 'tts' && video.draft) {
      draft = assetsDraftSchema.parse(video.draft)
    } else if (resumeFrom === 'assets' && video.draft) {
      draft = video.draft as VideoDraft
    } else {
      await log({
        status: 'script',
        phase: 'script',
        percent: 8,
        etaSec: 30,
        message: 'Escribiendo resumen y guión',
        line: `openrouter · guión · ${prompt.slice(0, 72)}`,
      })
      const script = await withProgressHeartbeat(
        log,
        {
          phase: 'script',
          percent: 10,
          etaSec: 35,
          message: 'Esperando el JSON del guión',
          line: 'openrouter · guión',
        },
        async () => {
          if (motionMode) {
            const result = await writeMotionScript({
              prompt,
              language,
              durationSec,
              bumper: brand.bumper,
              clipSec: videoLook.clipSec,
              videoLook: videoLook.key,
              imageFiles,
              imageNotes,
            })
            return {
              title: result.title,
              summary: result.summary,
              fallback: result.fallback,
              scenes: result.scenes.map(
                (s): VideoDraft['scenes'][number] => ({
                  narration: s.narration,
                  visualQuery: s.label || s.type,
                  onScreenTitle: s.label,
                  type: s.type,
                  label: s.label,
                  data: s.data,
                }),
              ),
            }
          }
          const result = await writeScript({
            prompt,
            language,
            visuals: 'stock',
            durationSec,
            bumper: brand.bumper,
            clipSec: videoLook.clipSec,
            videoLook: videoLook.key,
          })
          return {
            title: result.title,
            summary: result.summary,
            fallback: result.fallback,
            scenes: result.scenes.map(
              (s): VideoDraft['scenes'][number] => ({
                narration: s.narration,
                visualQuery: s.visualQuery,
                onScreenTitle: s.onScreenTitle || '',
              }),
            ),
          }
        },
      )
      draft = {
        title: script.title,
        summary: script.summary,
        sourceTitle: '',
        sourceExcerpt: '',
        prompt,
        language,
        musicId,
        targetDurationSec: durationSec,
        captionLook,
        bumperLook,
        videoLook: videoLook.key,
        scenes: script.scenes,
      }
      await log({
        phase: 'script',
        percent: 16,
        etaSec: 8,
        message: script.fallback ? 'Guión de respaldo listo para revisar' : 'Guión listo',
        line: script.fallback
          ? `guión fallback local · ${draft.scenes.length} escenas · OpenRouter no respondió a tiempo`
          : `guión ${draft.scenes.length} escenas · ${countWords(draft.scenes.map((s) => s.narration).join(' '))} pal · ${durationSec}s · ${draft.summary.slice(0, 80)}`,
      })
      await pb.collection('videos').update(videoId, {
        summary: draft.summary.slice(0, 4000),
        source_title: draft.title.slice(0, 300),
        draft,
        progress: logger.snapshot(),
      })
      if (!script.fallback) {
        await ledger(pb, video.user, videoId, 'openrouter', 1, { model: process.env.OPENROUTER_MODEL })
      }

      if (mode === 'guided') {
        await pauseReview(pb, job.id, videoId, 'script')
        return { paused: true, gate: 'script' }
      }
    }

    if (resumeFrom !== 'tts' && !motionMode) {
      await log({
        status: 'assets',
        phase: 'assets',
        percent: 22,
        etaSec: 30,
        message: 'Buscando clips de stock',
        line: `stock search · ${draft.scenes.length} escenas · ${orientation}`,
      })
      const assetsDraft: AssetsDraft = { ...draft, scenes: [] }
      const usedIds: string[] = []
      for (let i = 0; i < draft.scenes.length; i++) {
        const scene = draft.scenes[i]!
        const existing = 'stock' in scene ? (scene as AssetsDraft['scenes'][number]).stock : undefined
        const existingOptions =
          'stockOptions' in scene ? (scene as AssetsDraft['scenes'][number]).stockOptions : undefined
        let stock = existing
        let stockOptions = existingOptions
        if (!stock) {
          const found = await findStockCandidates(scene.visualQuery, orientation, {
            limit: STOCK_CHOICES,
            excludeIds: usedIds,
            signal: jobRunSignal(),
          })
          if (!found.length) throw new Error(`Sin stock para "${scene.visualQuery}"`)
          const picked = found[0]!
          stock = picked
          stockOptions = found
          await ledger(pb, video.user, videoId, picked.provider, 1, {
            id: picked.id,
            query: scene.visualQuery,
          })
          await log({
            phase: 'assets',
            percent: 22 + Math.round(((i + 1) / draft.scenes.length) * 10),
            message: `Clip escena ${i + 1}`,
            line: `stock ${picked.provider}:${picked.id} · ${scene.visualQuery}`,
          })
        } else if (!stockOptions?.length) {
          const extras = await findStockCandidates(scene.visualQuery, orientation, {
            limit: STOCK_CHOICES - 1,
            excludeIds: [...usedIds, stock.id],
            signal: jobRunSignal(),
          })
          stockOptions = [stock, ...extras]
        }
        if (!stock) throw new Error(`Sin stock para "${scene.visualQuery}"`)
        usedIds.push(stock.id)
        assetsDraft.scenes.push({ ...scene, stock, stockOptions })
      }
      draft = assetsDraft
      await pb.collection('videos').update(videoId, { draft: assetsDraft })

      if (mode === 'guided' && resumeFrom === 'assets') {
        await pauseReview(pb, job.id, videoId, 'assets')
        return { paused: true, gate: 'assets' }
      }
    }

    const assetsDraft = assetsDraftSchema.parse({ ...draft, captionLook, bumperLook, videoLook: videoLook.key })
    if (motionMode) {
      // El usuario pudo editar tipo y datos en la revisión: se dejan en algo que Remotion sabe dibujar.
      // split/gallery ya guardan rutas de archivo (no números), así que se respetan tal cual.
      assetsDraft.scenes = assetsDraft.scenes.map((scene) => {
        if (!scene.type || scene.type === 'split' || scene.type === 'gallery') return scene
        const fixed = normalizeMotionScene(
          { narration: scene.narration, type: scene.type, label: scene.label, data: scene.data },
          assetsDraft.title,
        )
        return { ...scene, type: fixed.type, label: fixed.label, data: fixed.data }
      })
    }
    if (aiImages) {
      // Imágenes de IA de fondo en unas pocas escenas, con tope de gasto. Si una falla, esa escena queda sin foto.
      const candidates = assetsDraft.scenes
        .map((scene, index) => ({ scene, index }))
        .filter(
          ({ scene }) =>
            scene.type && BACKGROUND_SCENE_TYPES.includes(scene.type as SceneType) && typeof scene.data?.bg !== 'string',
        )
        .slice(0, MAX_AI_SCENES)
      for (const [n, { scene, index }] of candidates.entries()) {
        const stem = `ai-bg-${index + 1}`
        const existing = ['.jpg', '.png', '.webp'].map((ext) => `${stem}${ext}`).find((f) => existsSync(join(publicDir, f)))
        if (existing) {
          imageFiles.push(existing)
          scene.data = { ...scene.data, bg: existing }
          continue
        }
        await log({
          status: 'assets',
          phase: 'assets',
          percent: 40,
          etaSec: 20,
          message: `Imagen de IA ${n + 1} de ${candidates.length}`,
          line: `imagen IA · escena ${index + 1}`,
        })
        try {
          const generated = await generateImage({
            prompt: `Fotografía de fondo para un video, sin texto, sin letras ni logotipos, composición limpia con espacio libre para rotular encima. Tema: ${scene.narration}`,
            model: typeof payload.image_model === 'string' ? payload.image_model : undefined,
            orientation,
          })
          if (!generated) continue
          const ext = generated.contentType.includes('png') ? '.png' : generated.contentType.includes('webp') ? '.webp' : '.jpg'
          const file = `${stem}${ext}`
          await writeFile(join(publicDir, file), generated.bytes)
          imageFiles.push(file)
          scene.data = { ...scene.data, bg: file, blend: 'soft-light' }
        } catch (err) {
          console.warn(`imagen IA de la escena ${index + 1} no disponible:`, err instanceof Error ? err.message : err)
        }
      }
    }
    await voiceAndRender({
      pb,
      logger,
      videoId,
      userId: String(video.user),
      slug: String(video.slug),
      kind: 'stock_video',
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
      musicId: assetsDraft.musicId || musicId,
      targetDurationSec: durationSec,
      title: assetsDraft.title,
      summary: assetsDraft.summary,
      sourceDomain: '',
      prompt,
      captionLook,
      bumperLook,
      assemble: payload.assemble === 'ffmpeg' ? 'ffmpeg' : 'remotion',
      videoLook: videoLook.key,
      visualMode,
      ...(themeOverride ? { themeOverride } : {}),
      defaultClipSec: videoLook.clipSec || nativeClipSec(),
      scenes: assetsDraft.scenes.map((scene) => ({
        narration: scene.narration,
        onScreenTitle: scene.onScreenTitle,
        visualQuery: scene.visualQuery,
        ...(motionMode && scene.type
          ? {
              motion: {
                type: scene.type,
                label: scene.label,
                data:
                  scene.type === 'cta'
                    ? { url: brand.contactUrl, phone: brand.contactPhone, ...scene.data }
                    : scene.data,
              },
            }
          : {}),
        resolveMedia: async (index) => {
          if (motionMode) {
            // Foto propia de fondo (data.bg): el archivo ya está en la carpeta pública.
            const bg = scene.type && scene.type !== 'split' && scene.type !== 'gallery' ? scene.data?.bg : undefined
            return typeof bg === 'string' && (imageFiles.includes(bg) || existsSync(join(publicDir, bg)))
              ? { imageSrc: bg }
              : {}
          }
          if (!scene.stock) throw new Error(`Escena ${index + 1} sin stock`)
          const clip = await downloadStockClip(
            {
              provider: scene.stock.provider,
              id: scene.stock.id,
              url: scene.stock.url,
              downloadUrl: scene.stock.downloadUrl,
              previewUrl: scene.stock.previewUrl || '',
              author: scene.stock.author,
              license: scene.stock.license || '',
            },
            publicDir,
            index,
          )
          // Escenas largas llevan hasta 4 planos: se descargan tantas alternativas distintas como haga falta.
          const wanted = brollClipCount(scene.narration, videoLook.broll) - 1
          const alts = (scene.stockOptions || []).filter((row) => row.id !== scene.stock?.id).slice(0, wanted)
          const extraSrcs: string[] = []
          for (const [n, alt] of alts.entries()) {
            const broll = await downloadStockClip(
              {
                provider: alt.provider,
                id: alt.id,
                url: alt.url,
                downloadUrl: alt.downloadUrl,
                previewUrl: alt.previewUrl || '',
                author: alt.author,
                license: alt.license || '',
              },
              publicDir,
              index,
              n === 0 ? 'b' : `b${n + 1}`,
            )
            extraSrcs.push(basename(broll.path))
          }
          const videoSrcB = extraSrcs[0]
          return {
            videoSrc: basename(clip.path),
            videoSrcB,
            ...(extraSrcs.length > 1 ? { videoSrcExtra: extraSrcs.slice(1) } : {}),
            stock: {
              provider: scene.stock.provider,
              id: scene.stock.id,
              url: scene.stock.url,
              author: scene.stock.author,
              license: scene.stock.license,
            },
          }
        },
      })),
    })
    return { paused: false }
}
