import { readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type PocketBase from 'pocketbase'
import {
  appendProgress,
  fetchUploadBytes,
  getUpload,
  listVideoUploads,
  socialDraftSchema,
  SOCIAL_SIZES,
  MAX_SOCIAL_SLIDES,
  findSocialLayout,
  findSocialPalette,
  type ProductionProgress,
  type SocialDraft,
  type SocialFormat,
  type SocialLayoutKey,
  type SocialPaletteKey,
} from '@agc/shared'
import { chatJson, generateImage } from './openrouter.js'
import { findStockPhoto } from './images.js'
import { bundleRemotion, renderSocialStill, withRenderSlot } from './render.js'
import {
  createLogger,
  downloadFile,
  ledger,
  pauseReview,
  mergeProjectBrand,
  prepareWorkDir,
  resolveBrand,
  withRetry,
  type JobRow,
  type ProduceResult,
} from './common.js'
import { writeZip } from './zip.js'

/** prompt → slides → imágenes → stills de Remotion → zip descargable. */
export async function produceSocialPost(pb: PocketBase, job: JobRow): Promise<ProduceResult> {
  const videoId = String(job.video || '')
  if (!videoId) throw new Error('Job sin video asociado')
  const video = await pb.collection('videos').getOne(videoId)
  const payload = (job.payload ?? {}) as {
    prompt?: string
    format?: SocialFormat
    postType?: 'single' | 'carousel'
    carouselKind?: string
    language?: string
    logo_key?: string
    contact_url?: string
    contact_phone?: string
    mode?: 'auto' | 'guided'
    resume_from?: 'start' | 'render'
    design?: string
  }
  const spec = (video.post_spec || {}) as {
    format?: SocialFormat
    postType?: 'single' | 'carousel'
    carouselKind?: string
  }
  const prompt = String(payload.prompt || video.prompt || '').trim()
  if (!prompt) throw new Error('Este post no tiene prompt')
  const format = (payload.format || spec.format || 'instagram_feed') as SocialFormat
  const postType = (payload.postType || spec.postType || 'single') as 'single' | 'carousel'
  const carouselKind = String(payload.carouselKind || spec.carouselKind || '')
  const language = String(payload.language || video.language || 'es')
  const logoKey = String(payload.logo_key || video.logo_key || '').trim().toLowerCase()
  const mode = (payload.mode || video.mode || 'guided') as 'auto' | 'guided'
  const resumeFrom = payload.resume_from || 'start'
  const size = SOCIAL_SIZES[format]

  const { workDir, publicDir } = await prepareWorkDir(videoId)
  const logger = createLogger(pb, videoId, (video.progress || null) as ProductionProgress | null)
  const { log } = logger

  try {
    const brand = mergeProjectBrand(await resolveBrand(pb, video, logoKey, publicDir), payload)
    const { brandName, logoSrc } = brand
    const uploads = await listVideoUploads(pb, videoId)

    let draft: SocialDraft

    if (resumeFrom !== 'start' && video.draft) {
      draft = socialDraftSchema.parse(video.draft)
    } else {
      await log({
        status: 'layout',
        phase: 'layout',
        percent: 10,
        etaSec: 40,
        message: 'Escribiendo el post',
        line: `openrouter · ${format} · ${postType}${carouselKind ? ` · ${carouselKind}` : ''}`,
      })
      draft = await writeSocialCopy({
        prompt,
        language,
        format,
        postType,
        carouselKind,
        uploadCount: uploads.length,
        design: String(payload.design || ''),
      })
      draft.slides = draft.slides.map((slide, i) => ({
        ...slide,
        uploadId: uploads[i]?.id || slide.uploadId,
      }))
      await ledger(pb, video.user, videoId, 'openrouter', 1, { step: 'social_copy', format })
      await pb.collection('videos').update(videoId, {
        draft,
        summary: draft.caption.slice(0, 4000),
        source_title: draft.title.slice(0, 300),
      })
      await log({
        phase: 'layout',
        percent: 20,
        etaSec: 30,
        message: 'Borrador listo',
        line: `slides ${draft.slides.length} · ${draft.title.slice(0, 70)}`,
      })

      if (mode === 'guided') {
        await pauseReview(pb, job.id, videoId, 'layout')
        return { paused: true, gate: 'layout' }
      }
    }

    const total = draft.slides.length
    await log({
      status: 'images',
      phase: 'images',
      percent: 26,
      etaSec: total * 20,
      message: 'Resolviendo imágenes',
      line: `images · ${total} slides`,
    })

    const uploadById = new Map(uploads.map((row) => [row.id, row]))
    for (let i = 0; i < total; i++) {
      const slide = draft.slides[i]!
      const stem = `slide-${String(i + 1).padStart(2, '0')}`
      let source = 'sin imagen'
      let upload = slide.uploadId ? uploadById.get(slide.uploadId) : undefined
      if (!upload && slide.uploadId) {
        try {
          upload = await getUpload(pb, slide.uploadId)
        } catch {
          upload = undefined
        }
      }
      if (upload) {
        const { bytes } = await fetchUploadBytes(pb, upload, '1200x1200')
        const file = `${stem}-bg.jpg`
        await writeFile(join(publicDir, file), bytes)
        slide.imagePath = file
        source = 'upload'
      } else if (slide.imagePrompt) {
        const generated = await generateImage({ prompt: slide.imagePrompt })
        if (generated) {
          const file = `${stem}-bg.${generated.contentType.includes('png') ? 'png' : 'jpg'}`
          await writeFile(join(publicDir, file), generated.bytes)
          slide.imagePath = file
          source = 'ia'
          await ledger(pb, video.user, videoId, 'image_gen', 1, {
            slide: i,
            model: process.env.OPENROUTER_IMAGE_MODEL,
          })
        } else {
          const photo = await findStockPhoto(
            slide.imagePrompt,
            size.height > size.width ? 'vertical' : 'horizontal',
          )
          if (photo) {
            const file = `${stem}-bg.jpg`
            try {
              await downloadFile(photo, join(publicDir, file))
              slide.imagePath = file
              source = 'stock'
            } catch {
              /* la card queda con el degradado */
            }
          }
        }
      }
      await log({
        phase: 'images',
        percent: 26 + Math.round(((i + 1) / total) * 22),
        etaSec: (total - i - 1) * 20,
        message: `Imagen ${i + 1}/${total}`,
        line: `slide ${i + 1}/${total} · ${source}`,
      })
    }
    await pb.collection('videos').update(videoId, { draft })

    await log({
      status: 'render',
      phase: 'render',
      percent: 52,
      etaSec: total * 12 + 60,
      message: 'Renderizando placas',
      line: `remotion still · ${size.label} · ${size.width}x${size.height}`,
    })
    const pngPaths = await withRenderSlot(async () => {
    const serveUrl = await bundleRemotion(publicDir)
    const pngPaths: { name: string; path: string }[] = []
    for (let i = 0; i < total; i++) {
      const slide = draft.slides[i]!
      const name = `${format}-${String(i + 1).padStart(2, '0')}.png`
      const outPath = join(workDir, name)
      await renderSocialStill({
        serveUrl,
        publicDir,
        outputPath: outPath,
        props: {
          headline: slide.headline,
          body: slide.body || '',
          brandName,
          logoSrc: logoSrc || undefined,
          contactUrl: brand.contactUrl || undefined,
          contactPhone: brand.contactPhone || undefined,
          imageSrc: slide.imagePath || undefined,
          kicker: total > 1 ? `${String(i + 1).padStart(2, '0')} / ${total}` : size.label,
          width: size.width,
          height: size.height,
          layout: findSocialLayout(slide.layout).key,
          palette: findSocialPalette(slide.palette).key,
        },
      })
      pngPaths.push({ name, path: outPath })
      await log({
        phase: 'render',
        percent: 52 + Math.round(((i + 1) / total) * 34),
        etaSec: (total - i - 1) * 12,
        message: `Placa ${i + 1}/${total}`,
        line: `still ${name}`,
      })
    }
    return pngPaths
    })

    await log({
      phase: 'render',
      percent: 90,
      etaSec: 20,
      message: 'Empaquetando ZIP',
      line: `zip ${pngPaths.length} placas + caption.txt`,
    })
    const zipPath = join(workDir, `${video.slug}.zip`)
    const zip = await writeZip(
      [
        ...pngPaths.map((row) => ({ name: row.name, path: row.path })),
        {
          name: 'caption.txt',
          content: `${draft.title}\n\n${draft.caption}\n`,
        },
      ],
      zipPath,
    )

    const zipBytes = await readFile(zip.path)
    await withRetry(() =>
      pb.collection('videos').update(videoId, {
        output_zip: new File([zipBytes], `${video.slug}.zip`, { type: 'application/zip' }),
      }),
    )
    await withRetry(() =>
      pb.collection('videos').update(videoId, {
        status: 'ready',
        stage: 'ready',
        review_gate: '',
        error: '',
        summary: draft.caption.slice(0, 4000),
        source_title: draft.title.slice(0, 300),
        draft,
        manifest: {
          title: draft.title,
          caption: draft.caption,
          language,
          kind: 'social_post',
          format,
          postType,
          carouselKind,
          size,
          brandName,
          hasLogo: Boolean(logoSrc),
          prompt,
          files: pngPaths.map((row) => row.name),
        },
        progress: appendProgress(logger.snapshot(), {
          phase: 'ready',
          percent: 100,
          etaSec: 0,
          message: 'Post listo',
          line: `ready ${video.slug}.zip · ${pngPaths.length} placas · ${Math.round(zip.bytes / 1024)} KB`,
        }),
      }),
    )
    return { paused: false }
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => undefined)
  }
}

async function writeSocialCopy(opts: {
  prompt: string
  language: string
  format: SocialFormat
  postType: 'single' | 'carousel'
  carouselKind: string
  uploadCount: number
  design?: string
}): Promise<SocialDraft> {
  const size = SOCIAL_SIZES[opts.format]
  const locked = opts.design && opts.design !== 'auto' ? findSocialLayout(opts.design).key : ''
  const slideCount =
    opts.postType === 'single'
      ? 1
      : opts.uploadCount > 0
        ? Math.min(MAX_SOCIAL_SLIDES, opts.uploadCount)
        : 5

  const prompt = `Eres director de arte de una mesa de diseño, no un copywriter de plantillas. Armá un post para ${size.label} (${size.width}×${size.height}).

Pedido del cliente:
${opts.prompt.slice(0, 4000)}

Reglas:
- Idioma: ${opts.language}
- Tipo: ${opts.postType === 'single' ? 'placa única' : `carrusel de ${slideCount} placas`}${
    opts.carouselKind ? ` (serie ${opts.carouselKind})` : ''
  }
- headline: máx 10 palabras. Es el texto grande. Sin comillas ni hashtags.
- body: 0 a 18 palabras. Puede ir vacío.
${
  opts.postType === 'carousel'
    ? '- Arco: gancho → desarrollo (una idea por placa) → cierre con acción.\n'
    : ''
}- caption: 3 a 5 frases + 4 a 8 hashtags.
- imagePrompt: fondo FOTOGRÁFICO en INGLÉS. Prohibido texto, logos, tipografía o watermarks en la imagen. El tipo lo pone el compositor.
- layout (una por placa): bleed | split | editorial | quote | frame | panel
  bleed=foto a sangre; split=foto + campo de tipo; editorial=titular enorme y foto en banda; quote=cita tipográfica; frame=foto recuadrada; panel=ficha numerada.
- palette: night | ink | paper | rust
- Variá layout y palette entre placas. No repitas el mismo layout dos veces seguidas.${
    locked ? `\n- FORZÁ layout="${locked}" en todas las placas.` : ''
  }
- Si hay ${opts.uploadCount || 0} fotos del cliente, se asignan en orden al crear el borrador; el humano las reasigna en revisión. imagePrompt es el fondo si suelta la foto.
- No inventes datos que el pedido no mencione.

Responde SOLO JSON:
{
  "title": string,
  "caption": string,
  "slides": [{ "headline": string, "body": string, "imagePrompt": string, "layout": string, "palette": string }]
}`

  const parsed = await chatJson<{
    title?: string
    caption?: string
    slides?: {
      headline?: string
      body?: string
      imagePrompt?: string
      layout?: string
      palette?: string
    }[]
  }>({ prompt, temperature: 0.6 })

  let slides = (parsed.slides || [])
    .map((slide) => {
      const layout = locked || findSocialLayout(slide.layout).key
      const palette = findSocialPalette(slide.palette).key
      return {
        headline: String(slide.headline || '').trim(),
        body: String(slide.body || '').trim(),
        imagePrompt: String(slide.imagePrompt || '').trim(),
        layout,
        palette,
      }
    })
    .filter((slide) => slide.headline)
    .slice(0, slideCount)
  while (slides.length < slideCount) {
    const i = slides.length
    slides.push({
      headline: slides[0]?.headline || `Placa ${i + 1}`,
      body: '',
      imagePrompt: '',
      layout: (locked || 'bleed') as SocialLayoutKey,
      palette: 'night' as SocialPaletteKey,
    })
  }
  if (!slides.length) throw new Error('El modelo no devolvió placas usables')

  return socialDraftSchema.parse({
    title: parsed.title || slides[0]!.headline,
    caption: parsed.caption || '',
    format: opts.format,
    postType: opts.postType,
    carouselKind: opts.carouselKind || undefined,
    slides,
  })
}
