import { readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type PocketBase from 'pocketbase'
import {
  appendProgress,
  fetchUploadBytes,
  listVideoUploads,
  socialDraftSchema,
  SOCIAL_SIZES,
  type ProductionProgress,
  type SocialDraft,
  type SocialFormat,
} from '@agc/shared'
import { chatJson, generateImage } from './openrouter.js'
import { findStockPhoto } from './images.js'
import { bundleRemotion, renderSocialStill } from './render.js'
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
      const upload = slide.uploadId ? uploadById.get(slide.uploadId) : undefined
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
          kicker: total > 1 ? `${i + 1} / ${total}` : size.label,
          width: size.width,
          height: size.height,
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
}): Promise<SocialDraft> {
  const size = SOCIAL_SIZES[opts.format]
  const slideCount =
    opts.postType === 'single' ? 1 : Math.max(3, Math.min(8, opts.uploadCount || 5))

  const prompt = `Eres director de contenido de redes. Armá un post para ${size.label}.

Pedido del cliente:
${opts.prompt.slice(0, 4000)}

Reglas:
- Idioma: ${opts.language}
- Tipo: ${opts.postType === 'single' ? 'placa única' : `carrusel de ${slideCount} placas`}${
    opts.carouselKind ? ` (formato ${opts.carouselKind})` : ''
  }
- headline: máx 12 palabras, sin comillas, sin hashtags. Es el texto grande de la placa.
- body: 0 a 22 palabras que completen la idea. Puede ir vacío en la primera placa si el headline se sostiene solo.
${
  opts.postType === 'carousel'
    ? '- La primera placa es el gancho, las del medio desarrollan una idea cada una y la última cierra con llamado a la acción.\n'
    : ''
}- caption: texto del post (3 a 5 frases) más 4 a 8 hashtags relevantes al final.
- imagePrompt: prompt en INGLÉS para generar el fondo fotográfico de la placa (sujeto, lugar, luz, lente). Sin texto ni logos en la imagen.
- No inventes datos, precios ni promesas que el pedido no mencione.

Responde SOLO JSON:
{
  "title": string,
  "caption": string,
  "slides": [{ "headline": string, "body": string, "imagePrompt": string }]
}`

  const parsed = await chatJson<{
    title?: string
    caption?: string
    slides?: { headline?: string; body?: string; imagePrompt?: string }[]
  }>({ prompt, temperature: 0.6 })

  const slides = (parsed.slides || [])
    .map((slide) => ({
      headline: String(slide.headline || '').trim(),
      body: String(slide.body || '').trim(),
      imagePrompt: String(slide.imagePrompt || '').trim(),
    }))
    .filter((slide) => slide.headline)
    .slice(0, opts.postType === 'single' ? 1 : 12)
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
