import cors from 'cors'
import express from 'express'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { z } from 'zod'
import {
  COPY_VOICE_PRESETS,
  IMAGE_MODEL_CATALOG,
  MUSIC_CATALOG,
  SOCIAL_FORMATS,
  SOCIAL_SIZES,
  STYLE_CATALOG,
  VISUAL_MODE_CATALOG,
  IMPLEMENTED_VISUAL_MODES,
  VIDEO_LOOK_CATALOG,
  VIDEO_MODEL_CATALOG,
  approveVideoStage,
  assertAccountCanProduce,
  authAsSuperuser,
  createServiceClient,
  enqueueAiVideo,
  enqueueRealEstate,
  enqueueSocialPost,
  enqueueStockVideo,
  ensurePersonalAccount,
  hashApiKey,
  listBrandLogos,
  listCatalogVoices,
  looksLikeApiKey,
  moreSceneStock,
  pickSceneStock,
  regenerateMotionScene,
  reopenVideoStage,
  selectCopyVariant,
  updateRealEstatePhotos,
  stopVideoProduction,
  deleteVideoProject,
  deleteCustomLook,
  listCustomLooks,
  renameCustomLook,
  AccountError,
  QuotaError,
  ReviewError,
  updateVideoDraft,
  videoDraftSchema,
  assetsDraftSchema,
  realEstateDraftSchema,
  socialDraftSchema,
} from '@agc/shared'

const PORT = Number(process.env.PORT || 3333)
const APP_URL = (process.env.APP_URL || 'http://localhost:3000').replace(/\/+$/, '')

const pb = createServiceClient()
await authAsSuperuser(pb)

type Tenant = { userId: string; accountId: string; keyId: string }

async function tenantFromAuth(header?: string): Promise<Tenant | null> {
  if (!header?.toLowerCase().startsWith('bearer ')) return null
  const raw = header.slice(7).trim()
  if (!looksLikeApiKey(raw)) return null
  const hash = hashApiKey(raw)
  try {
    const key = await pb.collection('api_keys').getFirstListItem(`key_hash = "${hash}" && revoked_at = null`)
    void pb.collection('api_keys').update(key.id, { last_used_at: new Date().toISOString() })
    const userId = key.user as string
    let accountId = String(key.account || '')
    if (!accountId) {
      const ensured = await ensurePersonalAccount(pb, userId)
      accountId = ensured.accountId
      void pb.collection('api_keys').update(key.id, { account: accountId })
    }
    const membership = await pb.collection('account_members').getFirstListItem(
      `account = "${accountId}" && user = "${userId}" && status != "removed"`,
    )
    assertAccountCanProduce({
      accountId,
      accountName: '',
      membershipId: membership.id,
      userId,
      role: membership.role as 'owner' | 'member',
      status: membership.status as 'active' | 'paused' | 'removed',
      label: String(membership.label || ''),
      quotaOverride: 0,
    })
    return { userId, accountId, keyId: key.id }
  } catch (err) {
    if (err instanceof AccountError) throw err
    return null
  }
}

function publicUrls(slug: string, videoId: string, kind?: string) {
  const isPost = kind === 'social_post'
  return {
    watch_url: `${APP_URL}/v/${slug}`,
    download_url: isPost
      ? `${APP_URL}/api/v/${slug}/download?kind=zip`
      : `${APP_URL}/api/v/${slug}/download`,
    review_url: `${APP_URL}/app/videos/${videoId}`,
    video_id: videoId,
  }
}

function jsonResult(payload: unknown, isError = false) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(payload) }],
    isError,
  }
}

function errorResult(err: unknown, fallback = 'Error') {
  const message =
    err instanceof QuotaError || err instanceof AccountError || err instanceof ReviewError
      ? err.message
      : err instanceof Error
        ? err.message
        : fallback
  return jsonResult({ error: message }, true)
}

const gateEnum = z.enum([
  'script',
  'assets',
  'photo_order',
  'copy',
  'layout',
  'scene_images',
  'motion',
  'clips',
])

const promptVideoSchema = {
  prompt: z
    .string()
    .min(12)
    .max(8000)
    .describe('Qué querés contar. El guión sale de acá; no hace falta URL.'),
  orientation: z.enum(['horizontal', 'vertical']).describe('horizontal 16:9 o vertical 9:16'),
  language: z.string().min(2).max(16).optional().describe('Código BCP 47, por defecto es'),
  voice: z
    .string()
    .min(1)
    .max(64)
    .optional()
    .describe('Clave del catálogo (jose, janninn, enrique, arthur, esme, fernanda, otto, leon, marcus, leonie, emilia, franziska) o voice_id. list_voices. Default: jose.'),
  music: z
    .string()
    .max(40)
    .optional()
    .describe(
      'Clave del catálogo local (none, upbeat, calm, cinematic, real_estate, corporate, playful, hopeful, acoustic, march, mystery). list_music. Default: upbeat.',
    ),
  logo: z
    .string()
    .min(1)
    .max(24)
    .optional()
    .describe('Clave del catálogo (a, b, brujula). Omitir = sin logo.'),
  contact_url: z.string().max(200).optional().describe('URL de contacto en cortinilla y pie.'),
  contact_phone: z.string().max(40).optional().describe('Teléfono de contacto en cortinilla y pie.'),
  bumper: z
    .enum(['none', 'out', 'in_out'])
    .optional()
    .describe('Cortinillas: none, out (default, pack shot), in_out (entrada + salida).'),
  bumperLook: z
    .object({
      bgColor: z
        .string()
        .regex(/^#[0-9A-Fa-f]{6}$/)
        .optional()
        .describe('Color de fondo hex #RRGGBB. Default #0c0c0c.'),
      logoSizePct: z
        .number()
        .min(12)
        .max(80)
        .optional()
        .describe('Tamaño del logo en % del lado corto (12–80). Default 32.'),
      contactSizePct: z
        .number()
        .min(3)
        .max(12)
        .optional()
        .describe('Tamaño de URL/teléfono en la cortinilla, % del lado corto (3–12). Default 6.'),
    })
    .optional()
    .describe('Look de las cortinillas: fondo, logo y tamaño de contacto.'),
  videoLook: z
    .enum(['news', 'social', 'cinematic', 'corporate', 'minimal', 'peach', 'editorial'])
    .optional()
    .describe(
      'Look editorial del montaje stock: news (default), social, cinematic, corporate, minimal. Transiciones, overlays y ritmo.',
    ),
  mode: z
    .enum(['auto', 'guided'])
    .optional()
    .describe('auto: sin pausas. guided: pausa en cada etapa revisable.'),
  duration_sec: z
    .number()
    .int()
    .min(20)
    .max(240)
    .optional()
    .describe('Duración objetivo en segundos (20–240, máx 4 min). Default: 45.'),
}

/** Solo el video de stock elige tipo de video; el de IA no lo recibe. */
const stockVideoSchema = {
  ...promptVideoSchema,
  visualMode: z
    .enum(['motion_stock', 'motion', 'motion_ai'])
    .optional()
    .describe(
      'Tipo de video: motion_stock (default, Remotion + clips de stock) o motion (100 % Remotion: todo por código, sin stock; en guiado pausa en el guión y se editan tipo y datos de cada escena) o motion_ai (como motion, más imágenes de IA de fondo en hasta 4 escenas; cada imagen cuesta una llamada al modelo de imagen). list_visual_modes.',
    ),
  custom_look_id: z
    .string()
    .min(1)
    .max(40)
    .optional()
    .describe('Solo visualMode=motion: id de un look propio guardado (list_looks). Tiene prioridad sobre videoLook.'),
}

const aiVideoSchema = {
  ...promptVideoSchema,
  image_model: z
    .string()
    .min(3)
    .max(120)
    .optional()
    .describe('Modelo OpenRouter de imagen. list_image_models. Default: google/gemini-2.5-flash-image'),
  video_model: z
    .string()
    .min(3)
    .max(120)
    .optional()
    .describe(
      'Modelo OpenRouter de video. list_video_models. Default: bytedance/seedance-2.0-fast (anima personajes). ken_burns = solo paneo.',
    ),
  visual_style: z
    .string()
    .min(2)
    .max(40)
    .optional()
    .describe(
      'Candado de look para todas las stills. list_visual_styles. Default: cinematic. clay | hyperreal | flat | cinematic | isometric | paper.',
    ),
  motion: z
    .enum(['animate', 'ken_burns', 'presenter'])
    .optional()
    .describe(
      'animate (default): Seedance anima cada still. ken_burns: solo paneo. presenter: avatar hablando (HeyGen) mezclado con stock. Con presenter hace falta scenario y person, salvo que pases avatar_id.',
    ),
  person: z
    .string()
    .max(2000)
    .optional()
    .describe('Descripción de la persona del avatar. Obligatoria en presenter si no hay avatar_id.'),
  scenario: z
    .string()
    .max(2000)
    .optional()
    .describe('Lugar, ropa y fondo de partida. Obligatorio si motion=presenter.'),
  avatar_id: z
    .string()
    .min(10)
    .max(40)
    .optional()
    .describe('Avatar ya guardado. Reusa la cara y la viste con el scenario de este video.'),
}

function createAGCServer(tenant: Tenant) {
  const server = new McpServer({ name: 'agc', version: '0.1.0' })
  const opts = { userId: tenant.userId, accountId: tenant.accountId }

  const stockHandler = async (input: {
    prompt: string
    orientation: 'horizontal' | 'vertical'
    language?: string
    voice?: string
    music?: string
    logo?: string
    mode?: 'auto' | 'guided'
    duration_sec?: number
    videoLook?: 'news' | 'social' | 'cinematic' | 'corporate' | 'minimal' | 'peach' | 'editorial'
    visualMode?: 'motion_stock' | 'motion' | 'motion_ai'
    custom_look_id?: string
  }) => {
    try {
      const created = await enqueueStockVideo(pb, opts, { ...input, kind: 'stock_video' })
      return jsonResult({
        ...created,
        review_url: `${APP_URL}/app/videos/${created.video_id}`,
        hint:
          input.mode === 'guided'
            ? 'Modo guiado: pausa en guión (gate=script) y clips (gate=assets). approve_stage para continuar.'
            : 'El render tarda varios minutos. Llamá get_job hasta status=done o failed.',
      })
    } catch (err) {
      return errorResult(err, 'No se pudo crear el video.')
    }
  }

  server.registerTool(
    'create_stock_video',
    {
      description:
        'Crea un video a partir de un prompt con clips de stock reales (Pexels/Pixabay) + voz + música. mode=auto corre todo; mode=guided pausa para revisión.',
      inputSchema: stockVideoSchema,
    },
    stockHandler,
  )

  server.registerTool(
    'create_news_video',
    {
      description:
        'Alias histórico de create_stock_video: ahora recibe prompt en lugar de URL de noticia.',
      inputSchema: stockVideoSchema,
    },
    stockHandler,
  )

  server.registerTool(
    'create_ai_video',
    {
      description:
        'Crea un video IA: stills con un estilo bloqueado (visual_style). motion=animate (default) pausa en movimiento para editar las sugerencias de la IA y luego anima con Seedance. motion=ken_burns = solo paneo, sin API de video.',
      inputSchema: aiVideoSchema,
    },
    async (input) => {
      try {
        const created = await enqueueAiVideo(pb, opts, { ...input, kind: 'ai_video' })
        return jsonResult({
          ...created,
          review_url: `${APP_URL}/app/videos/${created.video_id}`,
          hint:
            input.mode === 'guided'
              ? 'Guiado: pausa en plan de tomas, stills, movimiento y locución (después de los clips). approve_stage para continuar. reopen_stage vuelve a cualquier etapa de un video listo.'
              : 'Llamá get_job hasta status=done o failed. reopen_stage permite rehacer movimiento o clips conservando stills.',
        })
      } catch (err) {
        return errorResult(err, 'No se pudo crear el video IA.')
      }
    },
  )

  server.registerTool(
    'create_real_estate',
    {
      description:
        'Crea un recorrido de propiedad con fotos ya subidas al panel. En guiado el humano cura el elenco (orden, cuáles entran) antes de que la visión describa cada foto. El copy habla de la casa, no de cada recámara/baño. La duración sale de las fotos del elenco (~10 s cada una). upload_ids: POST /api/uploads.',
      inputSchema: {
        property: z.object({
          title: z.string().min(1).max(200),
          location: z.string().min(1).max(200),
          price: z.string().max(80).optional(),
          bedrooms: z.string().max(20).optional(),
          bathrooms: z.string().max(20).optional(),
          area: z.string().max(40).optional(),
          amenities: z.string().max(2000).optional(),
          notes: z.string().max(4000).optional(),
          copyVoices: z
            .array(z.string())
            .optional()
            .describe(`Claves de voz de copy: ${COPY_VOICE_PRESETS.map((p) => p.key).join(', ')}`),
        }),
        upload_ids: z.array(z.string().min(10)).min(1).max(40).describe('Fotos de la propiedad'),
        orientation: z.enum(['horizontal', 'vertical']).optional().describe('Default: vertical'),
        language: z.string().min(2).max(16).optional(),
        voice: z.string().min(1).max(64).optional(),
        music: z.string().max(40).optional().describe('Default: real_estate'),
        logo: z.string().min(1).max(24).optional(),
        contact_url: z.string().max(200).optional(),
        contact_phone: z.string().max(40).optional(),
        bumper: z.enum(['none', 'out', 'in_out']).optional(),
        bumperLook: z
          .object({
            bgColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
            logoSizePct: z.number().min(12).max(80).optional(),
          })
          .optional()
          .describe('Look de las cortinillas: fondo y tamaño de logo.'),
        mode: z.enum(['auto', 'guided']).optional().describe('Default: guided'),
        duration_sec: z
          .number()
          .int()
          .min(20)
          .max(240)
          .optional()
          .describe('Ignorado: la duración se calcula con las fotos del elenco.'),
      },
    },
    async (input) => {
      try {
        const created = await enqueueRealEstate(pb, opts, {
          ...input,
          kind: 'real_estate',
          property: {
            ...input.property,
            price: input.property.price ?? '',
            bedrooms: input.property.bedrooms ?? '',
            bathrooms: input.property.bathrooms ?? '',
            area: input.property.area ?? '',
            amenities: input.property.amenities ?? '',
            notes: input.property.notes ?? '',
          },
        })
        return jsonResult({
          ...created,
          review_url: `${APP_URL}/app/videos/${created.video_id}`,
          hint:
            'Guiado: 1) curá elenco (gate=photo_order, sin descripciones) 2) approve → visión 3) corregí descripciones 4) approve → copy 5) timeline gate=copy. update_photo_order / select_copy.',
        })
      } catch (err) {
        return errorResult(err, 'No se pudo crear el proyecto real estate.')
      }
    },
  )

  server.registerTool(
    'create_social_post',
    {
      description:
        'Crea una placa o un carrusel para redes, con el tamaño de cada red. Devuelve un ZIP con los PNG y el caption.',
      inputSchema: {
        prompt: z.string().min(8).max(8000).describe('Qué querés postear'),
        format: z.enum(SOCIAL_FORMATS).describe('Red y tamaño. Ver list_formats.'),
        postType: z.enum(['single', 'carousel']).optional().describe('Default: single'),
        carouselKind: z
          .string()
          .max(40)
          .optional()
          .describe('Estilo del carrusel: tips, checklist, antes y después…'),
        language: z.string().min(2).max(16).optional(),
        logo: z.string().min(1).max(24).optional(),
        contact_url: z.string().max(200).optional(),
        contact_phone: z.string().max(40).optional(),
        mode: z.enum(['auto', 'guided']).optional().describe('Default: guided'),
        design: z
          .string()
          .max(24)
          .optional()
          .describe('auto o un layout: bleed, split, editorial, quote, frame, panel'),
        upload_ids: z
          .array(z.string().min(10))
          .max(20)
          .optional()
          .describe('Fotos propias, una por placa y en orden. Máximo 20.'),
      },
    },
    async (input) => {
      try {
        const created = await enqueueSocialPost(pb, opts, {
          ...input,
          kind: 'social_post',
          postType: input.postType || 'single',
        })
        return jsonResult({
          ...created,
          review_url: `${APP_URL}/app/videos/${created.video_id}`,
          hint: 'Guiado: pausa en el borrador de placas (gate=layout). approve_stage gate=layout.',
        })
      } catch (err) {
        return errorResult(err, 'No se pudo crear el post.')
      }
    },
  )

  server.registerTool(
    'get_job',
    {
      description:
        'Estado del job. Si video_status=awaiting_review incluye draft y review_url. Cuando está ready incluye las URLs de descarga.',
      inputSchema: { job_id: z.string().min(10).describe('ID devuelto por create_*') },
    },
    async ({ job_id }) => {
      try {
        const job = await pb.collection('jobs').getFirstListItem(`id = "${job_id}" && account = "${tenant.accountId}"`)
        let video: Record<string, unknown> | null = null
        if (job.video) video = await pb.collection('videos').getOne(job.video as string)
        const ready = video?.status === 'ready'
        const reviewing = video?.status === 'awaiting_review'
        return jsonResult({
          job_id: job.id,
          status: job.status,
          type: job.type,
          attempts: job.attempts,
          error: job.error || video?.error || null,
          kind: video?.kind ?? null,
          stage: video?.stage ?? null,
          video_status: video?.status ?? null,
          mode: video?.mode ?? null,
          review_gate: video?.review_gate || null,
          logo_key: video?.logo_key || null,
          voice_id: video?.voice_id || null,
          music_id: video?.music_id || null,
          progress: video?.progress ?? null,
          ...(reviewing && video
            ? {
                draft: video.draft,
                review_url: `${APP_URL}/app/videos/${video.id}`,
                hint: reviewHint(String(video.review_gate || '')),
              }
            : {}),
          ...(ready && video
            ? publicUrls(String(video.slug), String(video.id), String(video.kind || ''))
            : {}),
        })
      } catch {
        return jsonResult({ error: 'Job no encontrado' }, true)
      }
    },
  )

  server.registerTool(
    'update_stage',
    {
      description:
        'Actualiza el borrador en awaiting_review. gate=script/scene_images/clips: título, resumen y escenas. gate=motion: motionPrompt y motionMode por escena. gate=assets: visualQuery (rebusca 4 clips). gate=photo_order/copy: draft de real estate. gate=layout: placas del post.',
      inputSchema: {
        video_id: z.string().min(10),
        gate: gateEnum.optional(),
        draft: z.union([
          videoDraftSchema,
          assetsDraftSchema,
          realEstateDraftSchema,
          socialDraftSchema,
        ]),
      },
    },
    async ({ video_id, draft, gate }) => {
      try {
        const updated = await updateVideoDraft(pb, tenant.accountId, video_id, draft, gate || 'script')
        return jsonResult(updated)
      } catch (err) {
        return errorResult(err)
      }
    },
  )

  server.registerTool(
    'update_photo_order',
    {
      description:
        'Cura el elenco de un proyecto real estate en gate=photo_order: orden, etiqueta, descripción (vision_notes) e included. order arranca en 0. Las fotos included=false no entran al video.',
      inputSchema: {
        video_id: z.string().min(10),
        photos: z
          .array(
            z.object({
              upload_id: z.string().min(10),
              label: z.string().max(60).optional(),
              order: z.number().int().min(0).optional(),
              vision_notes: z.string().max(280).optional(),
              included: z.boolean().optional(),
            }),
          )
          .min(1),
      },
    },
    async ({ video_id, photos }) => {
      try {
        const updated = await updateRealEstatePhotos(
          pb,
          tenant.accountId,
          video_id,
          photos.map((row, i) => ({
            uploadId: row.upload_id,
            label: row.label,
            order: row.order ?? i,
            visionNotes: row.vision_notes,
            included: row.included,
          })),
        )
        return jsonResult(updated)
      } catch (err) {
        return errorResult(err)
      }
    },
  )

  server.registerTool(
    'select_copy',
    {
      description:
        'Elige (y opcionalmente edita) una variante de copy en gate=copy. scenes es el timeline: un fragmento por foto del elenco.',
      inputSchema: {
        video_id: z.string().min(10),
        copy_key: z.string().min(1).describe('Clave de la variante: rory_sutherland, luxury_broker…'),
        title: z.string().max(200).optional(),
        summary: z.string().max(2000).optional(),
        narration: z.string().max(4000).optional(),
        scenes: z
          .array(
            z.object({
              narration: z.string(),
              onScreenTitle: z.string().max(80).optional(),
              photoUploadId: z.string().min(10).optional(),
            }),
          )
          .optional()
          .describe('Timeline: un fragmento por foto, en orden del elenco.'),
      },
    },
    async ({ video_id, copy_key, title, summary, narration, scenes }) => {
      try {
        const updated = await selectCopyVariant(pb, tenant.accountId, video_id, copy_key, {
          title,
          summary,
          narration,
          scenes,
        })
        return jsonResult(updated)
      } catch (err) {
        return errorResult(err)
      }
    },
  )

  server.registerTool(
    'pick_stock',
    {
      description:
        'Elige uno de los 4 clips (stockOptions) de una escena en gate=assets. scene es 0-based.',
      inputSchema: {
        video_id: z.string().min(10),
        scene: z.number().int().min(0).max(15),
        stock_id: z.string().min(1),
      },
    },
    async ({ video_id, scene, stock_id }) => {
      try {
        const picked = await pickSceneStock(pb, tenant.accountId, video_id, scene, stock_id)
        return jsonResult(picked)
      } catch (err) {
        return errorResult(err)
      }
    },
  )

  server.registerTool(
    'more_stock',
    {
      description:
        'Reemplaza los thumbnails no elegidos de una escena. El clip seleccionado se conserva.',
      inputSchema: {
        video_id: z.string().min(10),
        scene: z.number().int().min(0).max(15),
      },
    },
    async ({ video_id, scene }) => {
      try {
        const more = await moreSceneStock(pb, tenant.accountId, video_id, scene)
        return jsonResult(more)
      } catch (err) {
        return errorResult(err)
      }
    },
  )

  server.registerTool(
    'approve_stage',
    {
      description:
        'Aprueba el gate actual y reencola el job: script → imágenes, scene_images → motion, motion → Seedance, clips → voz, photo_order → visión o copy (si el elenco ya está descrito), copy → voz+render, layout → placas.',
      inputSchema: {
        video_id: z.string().min(10),
        gate: gateEnum.optional(),
      },
    },
    async ({ video_id, gate }) => {
      try {
        const approved = await approveVideoStage(pb, tenant.accountId, video_id, gate || 'script')
        return jsonResult({
          ...approved,
          hint: 'Job reencolado. Seguí con get_job hasta done/failed.',
        })
      } catch (err) {
        return errorResult(err)
      }
    },
  )

  server.registerTool(
    'regenerate_scene',
    {
      description:
        'Videos 100 % Remotion o de stock en gate=script: pide al LLM reescribir UNA escena (narración y tipo/datos, o narración y búsqueda de clip en stock) sin tocar las demás. Vuelve a pausar en el guión; revisa con get_job y aprueba con approve_stage. scene es el número de escena empezando en 1.',
      inputSchema: {
        video_id: z.string().min(10),
        scene: z.number().int().min(1).max(40),
        hint: z.string().max(300).optional().describe('Indicación opcional, ej. "hazla una lista de tres pasos".'),
      },
    },
    async ({ video_id, scene, hint }) => {
      try {
        const result = await regenerateMotionScene(pb, tenant.accountId, video_id, scene - 1, hint)
        return jsonResult({ ...result, hint: 'Job reencolado. Cuando vuelva a awaiting_review (gate=script) revisa el borrador.' })
      } catch (err) {
        return errorResult(err)
      }
    },
  )

  server.registerTool(
    'reopen_stage',
    {
      description:
        'Reabre un video listo, fallido o en revisión y vuelve a una etapa anterior. Conserva guión y stills. target=ai_clips solo regenera tomas sin clip (rerun_all_clips=true para todas). target=motion edita movimiento. refresh_motion pide sugerencias nuevas.',
      inputSchema: {
        video_id: z.string().min(10),
        target: z.enum([
          'script',
          'assets',
          'photo_order',
          'copy',
          'layout',
          'scene_images',
          'motion',
          'ai_clips',
          'tts',
          'render',
        ]),
        video_model: z
          .string()
          .min(3)
          .max(120)
          .optional()
          .describe('Modelo de video al reabrir motion/ai_clips. Default: Seedance 2.0 Fast.'),
        refresh_motion: z
          .boolean()
          .optional()
          .describe('Si true, la IA vuelve a escribir motionPrompt de cada escena.'),
        rerun_all_clips: z
          .boolean()
          .optional()
          .describe('Si true, Seedance regenera también las tomas que ya tienen clip. Default: solo las que faltan.'),
      },
    },
    async ({ video_id, target, video_model, refresh_motion, rerun_all_clips }) => {
      try {
        const reopened = await reopenVideoStage(pb, tenant.accountId, video_id, {
          target,
          video_model,
          refresh_motion,
          rerun_all_clips,
        })
        return jsonResult({
          ...reopened,
          review_url: `${APP_URL}/app/videos/${video_id}`,
          hint:
            reopened.status === 'awaiting_review'
              ? reviewHint(String(reopened.review_gate || target))
              : 'Job reencolado. Seguí con get_job hasta done/failed o awaiting_review.',
        })
      } catch (err) {
        return errorResult(err)
      }
    },
  )

  server.registerTool(
    'stop_video',
    {
      description:
        'Corta un proyecto colgado o en curso. Marca el job failed, invalida el run_token para que el worker aborte el fetch y suelte el slot. El proyecto queda failed; reopen_stage o delete_video después.',
      inputSchema: { video_id: z.string().min(10) },
    },
    async ({ video_id }) => {
      try {
        const stopped = await stopVideoProduction(pb, tenant.accountId, video_id)
        return jsonResult({
          ...stopped,
          review_url: `${APP_URL}/app/videos/${video_id}`,
          hint: 'Job cortado. reopen_stage para editar o delete_video para borrar.',
        })
      } catch (err) {
        return errorResult(err)
      }
    },
  )

  server.registerTool(
    'delete_video',
    {
      description:
        'Borra un proyecto. Si el job sigue claimed, lo corta antes. Jobs y uploads se van en cascada. No se puede deshacer.',
      inputSchema: { video_id: z.string().min(10) },
    },
    async ({ video_id }) => {
      try {
        const deleted = await deleteVideoProject(pb, tenant.accountId, video_id)
        return jsonResult(deleted)
      } catch (err) {
        return errorResult(err)
      }
    },
  )

  server.registerTool(
    'list_voices',
    {
      description:
        'Lista el catálogo de voces. Usá la clave (jose, esme, fernanda, …) en create_stock_video({ voice: "jose" }). Default: jose.',
    },
    async () => {
      return jsonResult({
        items: listCatalogVoices(),
        hint: 'create_stock_video({ ..., voice: "jose" }). Default = jose.',
      })
    },
  )

  server.registerTool(
    'list_music',
    {
      description:
        'Lista las camas musicales disponibles. Usá la clave en create_* ({ music: "calm" }). none = sin música.',
    },
    async () => {
      return jsonResult({
        items: MUSIC_CATALOG.map((track) => ({
          key: track.key,
          label: track.label,
          note: track.note,
          volume: track.volume,
          title: track.title || null,
          artist: track.artist || null,
          license: track.license || null,
          duration_sec: track.durationSec || null,
        })),
        hint: 'create_stock_video({ ..., music: "calm" }). Default = upbeat.',
      })
    },
  )

  server.registerTool(
    'list_image_models',
    {
      description: 'Modelos OpenRouter de imagen para create_ai_video ({ image_model }).',
    },
    async () => {
      return jsonResult({
        items: IMAGE_MODEL_CATALOG,
        hint: 'create_ai_video({ ..., image_model: "google/gemini-2.5-flash-image" })',
      })
    },
  )

  server.registerTool(
    'list_video_models',
    {
      description:
        'Modelos OpenRouter de video para create_ai_video ({ video_model }). ken_burns = solo anima la imagen.',
    },
    async () => {
      return jsonResult({
        items: VIDEO_MODEL_CATALOG,
        hint: 'create_ai_video({ ..., video_model: "bytedance/seedance-2.0-fast" })',
      })
    },
  )

  server.registerTool(
    'list_looks',
    {
      description:
        'Looks disponibles: los integrados (create_stock_video({ videoLook })) y los propios de la cuenta, creados desde una imagen de referencia (create_stock_video({ visualMode: "motion", custom_look_id })).',
    },
    async () => {
      try {
        const custom = await listCustomLooks(pb, tenant.accountId).catch(() => [])
        return jsonResult({
          builtin: VIDEO_LOOK_CATALOG.map((look) => ({ key: look.key, label: look.label, note: look.note })),
          custom: custom.map((look) => ({
            id: look.id,
            name: look.name,
            tone: look.theme.surface.tone,
            colors: [look.theme.surface.bg, look.theme.surface.ink, look.theme.accent, look.theme.surface.accent2].filter(Boolean),
          })),
          hint: 'Renombrar: rename_custom_look. Borrar: delete_custom_look. Crear uno nuevo: subir una referencia en la web (visualMode motion).',
        })
      } catch (err) {
        return errorResult(err, 'No se pudieron listar los looks.')
      }
    },
  )

  server.registerTool(
    'rename_custom_look',
    {
      description: 'Cambia el nombre de un look propio guardado (id de list_looks).',
      inputSchema: { id: z.string().min(1).max(40), name: z.string().min(1).max(60) },
    },
    async ({ id, name }) => {
      try {
        return jsonResult(await renameCustomLook(pb, tenant.accountId, id, name))
      } catch (err) {
        return errorResult(err, 'No se pudo renombrar el look.')
      }
    },
  )

  server.registerTool(
    'delete_custom_look',
    {
      description:
        'Borra un look propio guardado. Los videos ya generados no cambian; uno en cola que lo use sigue con el look base.',
      inputSchema: { id: z.string().min(1).max(40) },
    },
    async ({ id }) => {
      try {
        await deleteCustomLook(pb, tenant.accountId, id)
        return jsonResult({ deleted: id })
      } catch (err) {
        return errorResult(err, 'No se pudo borrar el look.')
      }
    },
  )

  server.registerTool(
    'list_visual_modes',
    {
      description:
        'Tipos de video para create_stock_video ({ visualMode }): Remotion + stock, 100 % Remotion o Remotion + imágenes de IA (motion_ai). `motion_stock_ai` aún no está disponible.',
    },
    async () => {
      return jsonResult({
        items: VISUAL_MODE_CATALOG.map((mode) => ({
          key: mode.key,
          label: mode.label,
          note: mode.note,
          available: IMPLEMENTED_VISUAL_MODES.includes(mode.key),
        })),
        hint: 'create_stock_video({ ..., visualMode: "motion" }). Default = motion_stock.',
      })
    },
  )

  server.registerTool(
    'list_visual_styles',
    {
      description:
        'Estilos visuales bloqueados para create_ai_video ({ visual_style }). Mismo look en todas las stills.',
    },
    async () => {
      return jsonResult({
        items: STYLE_CATALOG.map((style) => ({
          key: style.key,
          label: style.label,
          note: style.note,
        })),
        hint: 'create_ai_video({ ..., visual_style: "clay" | "hyperreal" | "flat" | "cinematic" | "isometric" | "paper" })',
      })
    },
  )

  server.registerTool(
    'list_formats',
    {
      description: 'Lista los formatos de post con su tamaño en píxeles.',
    },
    async () => {
      return jsonResult({
        items: Object.entries(SOCIAL_SIZES).map(([key, size]) => ({ key, ...size })),
        copy_voices: COPY_VOICE_PRESETS,
      })
    },
  )

  server.registerTool(
    'list_logos',
    {
      description:
        'Lista el catálogo de logos de este tenant. Usá la clave (a, b, brujula) en create_*. Si omitís logo, el proyecto sale sin marca.',
    },
    async () => {
      try {
        const logos = await listBrandLogos(pb, tenant.accountId)
        return jsonResult({
          items: logos.map((logo) => ({ key: logo.key, label: logo.label })),
          hint: 'create_stock_video({ ..., logo: "a" }). Sin logo = sin marca.',
        })
      } catch (err) {
        return errorResult(err, 'No se pudo listar logos')
      }
    },
  )

  server.registerTool(
    'list_videos',
    {
      description: 'Lista los proyectos de esta cuenta (más recientes primero).',
      inputSchema: {
        limit: z.number().int().min(1).max(50).optional(),
        kind: z
          .enum(['stock_video', 'ai_video', 'real_estate', 'social_post'])
          .optional()
          .describe('Filtra por tipo de proyecto'),
      },
    },
    async ({ limit, kind }) => {
      const filter = kind
        ? `account = "${tenant.accountId}" && kind = "${kind}"`
        : `account = "${tenant.accountId}"`
      const page = await pb.collection('videos').getList(1, limit ?? 20, {
        filter,
        sort: '-created',
      })
      const items = page.items.map((v) => ({
        id: v.id,
        slug: v.slug,
        kind: v.kind || 'stock_video',
        status: v.status,
        stage: v.stage,
        mode: v.mode,
        review_gate: v.review_gate,
        orientation: v.orientation,
        logo_key: v.logo_key || null,
        voice_id: v.voice_id || null,
        music_id: v.music_id || null,
        prompt: v.prompt || null,
        title: v.source_title || null,
        created: v.created,
        ...(v.status === 'awaiting_review' ? { review_url: `${APP_URL}/app/videos/${v.id}` } : {}),
        ...(v.status === 'ready' ? publicUrls(String(v.slug), v.id, String(v.kind || '')) : {}),
      }))
      return jsonResult({ total: page.totalItems, items })
    },
  )

  server.registerTool(
    'get_video',
    {
      description: 'Detalle de un proyecto propio: estado, draft/manifiesto y URLs si aplica.',
      inputSchema: { video_id: z.string().min(10) },
    },
    async ({ video_id }) => {
      try {
        const v = await pb.collection('videos').getFirstListItem(`id = "${video_id}" && account = "${tenant.accountId}"`)
        return jsonResult({
          id: v.id,
          slug: v.slug,
          kind: v.kind || 'stock_video',
          status: v.status,
          stage: v.stage,
          mode: v.mode,
          review_gate: v.review_gate,
          error: v.error,
          orientation: v.orientation,
          language: v.language,
          voice_id: v.voice_id || null,
          music_id: v.music_id || null,
          logo_key: v.logo_key || null,
          prompt: v.prompt || null,
          property: v.property || null,
          post_spec: v.post_spec || null,
          title: v.source_title || null,
          summary: v.summary,
          draft: v.draft,
          manifest: v.manifest || null,
          duration_sec: v.duration_sec,
          ...(v.status === 'awaiting_review'
            ? { review_url: `${APP_URL}/app/videos/${v.id}`, hint: reviewHint(String(v.review_gate || '')) }
            : {}),
          ...(v.status === 'ready'
            ? {
                ...publicUrls(String(v.slug), v.id, String(v.kind || '')),
                hint: 'Video listo. reopen_stage vuelve a guión, stills, movimiento o clips sin perder lo que no toques.',
              }
            : {}),
        })
      } catch {
        return jsonResult({ error: 'Proyecto no encontrado' }, true)
      }
    },
  )

  return server
}

function reviewHint(gate: string) {
  if (gate === 'assets') {
    return 'Revisá clips (stock + stockOptions). pick_stock / more_stock, luego approve_stage gate=assets.'
  }
  if (gate === 'photo_order') {
    return 'Curá el elenco con update_photo_order (orden, included, vision_notes). Si aún no hay descripciones, approve_stage las pide; si ya están, pasa a copy.'
  }
  if (gate === 'copy') {
    return 'Revisá el timeline (foto + locución) con select_copy, luego approve_stage gate=copy.'
  }
  if (gate === 'layout') {
    return 'Editá las placas con update_stage gate=layout, luego approve_stage gate=layout.'
  }
  if (gate === 'scene_images') {
    return 'Revisá stills (estilo bloqueado). update_stage si cambiás imagePrompt; approve_stage pasa a gate=motion.'
  }
  if (gate === 'motion') {
    return 'Revisá motionPrompt de cada escena (personajes, objetos, entorno) y motionMode animate|ken_burns. update_stage gate=motion, luego approve_stage para Seedance.'
  }
  if (gate === 'clips') {
    return 'Revisá la locución (escrita a la medida de cada clip). update_stage gate=clips, luego approve_stage para voz y montaje.'
  }
  return 'Revisá/editá el draft y approve_stage con gate=script.'
}

const app = express()
app.use(cors({ origin: '*', exposedHeaders: ['Mcp-Session-Id'] }))
app.use(express.json({ limit: '4mb' }))

function mcpMethodNotAllowed(_req: express.Request, res: express.Response) {
  res.set('Allow', 'POST')
  res.status(405).json({
    jsonrpc: '2.0',
    error: { code: -32000, message: 'Method not allowed. Este MCP es POST (Streamable HTTP).' },
    id: null,
  })
}

app.get('/', (_req, res) => {
  res.json({ ok: true, service: 'mcp', endpoint: '/mcp' })
})

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'mcp' })
})

// Stateless Streamable HTTP: solo POST. GET/HEAD/DELETE = 405 para que
// Hermes y el SDK Python no traten un SSE huérfano como fallo de conexión.
app.head('/mcp', mcpMethodNotAllowed)
app.get('/mcp', mcpMethodNotAllowed)
app.delete('/mcp', mcpMethodNotAllowed)

app.post('/mcp', async (req, res) => {
  try {
    const tenant = await tenantFromAuth(req.header('authorization') ?? req.header('Authorization'))
    if (!tenant) {
      res.status(401).json({
        jsonrpc: '2.0',
        error: { code: -32001, message: 'API key inválida. Usa Authorization: Bearer agc_…' },
        id: null,
      })
      return
    }

    const server = createAGCServer(tenant)
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      // JSON plano: Cloudflare delante rompe el SSE por defecto del SDK, y Hermes
      // espera application/json en initialize + tools/list.
      enableJsonResponse: true,
    })
    await server.connect(transport)
    await transport.handleRequest(req, res, req.body)
    res.on('close', () => {
      void transport.close()
      void server.close()
    })
  } catch (err) {
    if (err instanceof AccountError) {
      res.status(403).json({
        jsonrpc: '2.0',
        error: { code: -32003, message: err.message },
        id: null,
      })
      return
    }
    res.status(500).json({
      jsonrpc: '2.0',
      error: { code: -32603, message: err instanceof Error ? err.message : 'Error MCP' },
      id: null,
    })
  }
})

app.listen(PORT, () => {
  console.log(`agc MCP en http://0.0.0.0:${PORT}/mcp`)
})
