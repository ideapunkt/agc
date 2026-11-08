import { z } from 'zod'
import { MAX_SOCIAL_SLIDES, PROJECT_KINDS, SOCIAL_FORMATS } from './constants'
import { BUMPER_MODES, bumperLookSchema } from './branding'
import { MAX_DURATION_SEC, MAX_SCRIPT_SCENES, MIN_DURATION_SEC } from './duration'
import { captionLookSchema } from './captions'
import { recordingDraftSchema } from './recording'
import { videoLookKeySchema } from './looks'
import { isVisualModeImplemented, sceneTypeSchema, visualModeSchema } from './templates'

export const orientationSchema = z.enum(['horizontal', 'vertical'])
export const productionModeSchema = z.enum(['auto', 'guided'])
export const projectKindSchema = z.enum(PROJECT_KINDS)
export const reviewGateSchema = z.enum([
  'script',
  'assets',
  'photo_order',
  'copy',
  'layout',
  'scene_images',
  'motion',
  'clips',
  'overlays',
])

export const draftSceneSchema = z.object({
  narration: z.string().default(''),
  /** Escena gráfica del modo `motion`: tipo, etiqueta y datos propios del tipo. */
  type: sceneTypeSchema.optional(),
  label: z.string().max(80).optional(),
  data: z.record(z.string(), z.unknown()).optional(),
  visualQuery: z.string().min(1),
  onScreenTitle: z.string().optional().default(''),
  imagePrompt: z.string().optional(),
  imageUrl: z.string().optional(),
  imagePath: z.string().optional(),
  /** Upload donde quedó guardada la imagen generada, para no regenerarla. */
  imageUploadId: z.string().optional(),
  /** Qué se mueve en Seedance (personajes, objetos, entorno). Lo edita el usuario en gate=motion. */
  motionPrompt: z.string().optional(),
  /** Por escena: animar con IA o solo paneo. Default = motionIntent del draft. */
  motionMode: z.enum(['animate', 'ken_burns']).optional(),
  /** Presentador: la toma es el avatar hablando, o un clip de stock. */
  visualSource: z.enum(['avatar', 'stock']).optional(),
  /** Lugar, ropa y fondo de esta toma del presentador. La cara no se redescribe. */
  setting: z.string().max(500).optional(),
  /** Qué hace la persona en esta toma (gesto, objeto, desplazamiento). */
  action: z.string().max(400).optional(),
  clipUrl: z.string().optional(),
  clipPath: z.string().optional(),
  /** Upload del mp4 animado, para no volver a pedir Seedance en tomas que ya salieron. */
  clipUploadId: z.string().optional(),
})

export const styleCastMemberSchema = z.object({
  name: z.string().min(1).max(80),
  look: z.string().min(1).max(400),
})

export const draftStockSchema = z.object({
  provider: z.enum(['pexels', 'pixabay']),
  id: z.string(),
  url: z.string(),
  downloadUrl: z.string(),
  previewUrl: z.string().optional(),
  previewVideoUrl: z.string().optional(),
  author: z.string(),
  license: z.string().optional(),
})

export const draftSceneWithStockSchema = draftSceneSchema.extend({
  stock: draftStockSchema.optional(),
  stockOptions: z.array(draftStockSchema).max(4).optional(),
})

export const videoDraftSchema = z.object({
  title: z.string().min(1),
  summary: z.string().min(1),
  sourceTitle: z.string().optional().default(''),
  sourceExcerpt: z.string().optional().default(''),
  sourceUrl: z.string().optional(),
  prompt: z.string().optional(),
  language: z.string().min(2).max(16).optional(),
  musicId: z.string().optional(),
  visualStyle: z.string().optional(),
  styleLabel: z.string().optional(),
  /** Proyecto: clips IA, solo paneo, o presentador + stock. */
  motionIntent: z.enum(['animate', 'ken_burns', 'presenter']).optional(),
  /** Cara reutilizable y escenario de este video. */
  presenter: z
    .object({
      person: z.string().max(2000).default(''),
      scenario: z.string().max(2000).default(''),
      avatarId: z.string().optional(),
      portraitPath: z.string().optional(),
      portraitUploadId: z.string().optional(),
      portraitUrl: z.string().optional(),
      /** Caras generadas para elegir una antes de vestir las escenas. */
      portraitOptions: z
        .array(
          z.object({
            uploadId: z.string(),
            url: z.string(),
            model: z.string().optional(),
            avatarId: z.string().optional(),
          }),
        )
        .max(6)
        .optional(),
      /** Pide al worker otra cara y vuelve a pausar en el plan. */
      portraitRequest: z.object({ model: z.string().min(1) }).optional(),
    })
    .optional(),
  cast: z.array(styleCastMemberSchema).max(8).optional(),
  targetDurationSec: z.number().int().min(MIN_DURATION_SEC).max(MAX_DURATION_SEC).optional(),
  captionLook: captionLookSchema.optional(),
  bumperLook: bumperLookSchema.optional(),
  videoLook: videoLookKeySchema.optional(),
  scenes: z.array(draftSceneSchema).min(1).max(MAX_SCRIPT_SCENES),
})

export const assetsDraftSchema = videoDraftSchema.extend({
  scenes: z.array(draftSceneWithStockSchema).min(1).max(MAX_SCRIPT_SCENES),
})

export const REAL_ESTATE_ZONE_KEYS = ['exterior', 'ground', 'upper', 'roof', 'amenities', 'other'] as const
export const realEstateZoneSchema = z.enum(REAL_ESTATE_ZONE_KEYS)

export const photoDraftItemSchema = z.object({
  uploadId: z.string(),
  /** Zona de la casa a la que pertenece la foto (el humano manda; la visión solo sugiere). */
  zone: realEstateZoneSchema.optional().default('other'),
  label: z.string().default(''),
  order: z.number().int().min(0),
  visionNotes: z.string().optional().default(''),
  fileName: z.string().optional(),
  /** Si false, la foto no entra al video ni a la visión. */
  included: z.boolean().optional().default(true),
  /** La visión cree que es el mismo espacio que otra foto del elenco. */
  redundant: z.boolean().optional().default(false),
})

export const copyVariantSchema = z.object({
  key: z.string(),
  label: z.string(),
  title: z.string(),
  summary: z.string(),
  narration: z.string(),
  scenes: z
    .array(
      z.object({
        narration: z.string(),
        onScreenTitle: z.string().optional().default(''),
        photoUploadId: z.string().optional(),
      }),
    )
    .optional(),
})

export const areaPoiSchema = z.object({
  name: z.string(),
  category: z.string(),
  lat: z.number(),
  lng: z.number(),
  distanceM: z.number(),
  minutes: z.number(),
  mode: z.enum(['walk', 'drive']),
})

export const areaDraftSchema = z.object({
  lat: z.number(),
  lng: z.number(),
  pois: z.array(areaPoiSchema),
  /** Locución de la escena de zona (editable). */
  narration: z.string().default(''),
})
export type AreaDraft = z.infer<typeof areaDraftSchema>

export const realEstateDraftSchema = z.object({
  /** Análisis de la zona (puntos de interés cercanos); ausente si la ficha no trae coordenadas. */
  area: areaDraftSchema.optional(),
  title: z.string().optional().default(''),
  summary: z.string().optional().default(''),
  language: z.string().optional(),
  targetDurationSec: z.number().int().min(MIN_DURATION_SEC).max(MAX_DURATION_SEC).optional(),
  photos: z.array(photoDraftItemSchema).default([]),
  copyVariants: z.array(copyVariantSchema).default([]),
  selectedCopyKey: z.string().optional(),
  captionLook: captionLookSchema.optional(),
  bumperLook: bumperLookSchema.optional(),
  scenes: z
    .array(
      z.object({
        narration: z.string(),
        onScreenTitle: z.string().optional().default(''),
        photoUploadId: z.string(),
        visualQuery: z.string().optional().default('property interior'),
      }),
    )
    .optional(),
})

export const socialLayoutKeySchema = z.enum([
  'bleed',
  'split',
  'editorial',
  'quote',
  'frame',
  'panel',
])
export const socialPaletteKeySchema = z.enum(['ink', 'paper', 'rust', 'night'])

export const socialSlideSchema = z.object({
  headline: z.string(),
  body: z.string().optional().default(''),
  imagePrompt: z.string().optional(),
  uploadId: z.string().optional(),
  imagePath: z.string().optional(),
  layout: socialLayoutKeySchema.optional(),
  palette: socialPaletteKeySchema.optional(),
})

export const socialDraftSchema = z.object({
  title: z.string(),
  caption: z.string(),
  format: z.enum(SOCIAL_FORMATS),
  postType: z.enum(['single', 'carousel']),
  carouselKind: z.string().optional(),
  slides: z.array(socialSlideSchema).min(1).max(MAX_SOCIAL_SLIDES),
})

export const propertyInputSchema = z.object({
  title: z.string().min(1).max(200),
  location: z.string().min(1).max(200),
  price: z.string().max(80).optional().default(''),
  bedrooms: z.string().max(20).optional().default(''),
  bathrooms: z.string().max(20).optional().default(''),
  area: z.string().max(40).optional().default(''),
  /** Coordenadas del pin (texto, como llegan del formulario). Sin ellas no hay análisis de zona. */
  lat: z.string().max(24).optional().default(''),
  lng: z.string().max(24).optional().default(''),
  /** Niveles de la propiedad ("1", "2", "3"…): la IA no inventa plantas. */
  levels: z.string().max(10).optional().default(''),
  amenities: z.string().max(2000).optional().default(''),
  notes: z.string().max(4000).optional().default(''),
  copyVoices: z.array(z.string()).optional(),
})

export const createStockVideoInput = z.object({
  kind: z.literal('stock_video').default('stock_video'),
  prompt: z.string().trim().min(12).max(8000),
  orientation: orientationSchema,
  language: z.string().min(2).max(16).optional(),
  voice: z.string().trim().min(1).max(64).optional(),
  include_logo: z.boolean().optional(),
  logo: z
    .string()
    .trim()
    .toLowerCase()
    .min(1)
    .max(24)
    .regex(/^[a-z0-9_-]+$/)
    .optional(),
  mode: productionModeSchema.optional(),
  music: z.string().trim().max(40).optional(),
  contact_url: z.string().trim().max(200).optional(),
  contact_phone: z.string().trim().max(40).optional(),
  bumper: z.enum(BUMPER_MODES).optional(),
  duration_sec: z.number().int().min(MIN_DURATION_SEC).max(MAX_DURATION_SEC).optional(),
  captionLook: captionLookSchema.optional(),
  bumperLook: bumperLookSchema.optional(),
  videoLook: videoLookKeySchema.optional(),
  visualMode: visualModeSchema
    .refine(isVisualModeImplemented, { message: 'Ese modo visual todavía no está disponible' })
    .optional(),
  /** Imágenes propias (colección `uploads`) para las escenas split y gallery del modo 100 % Remotion. */
  upload_ids: z.array(z.string().trim().min(1).max(40)).max(8).optional(),
  /** Imagen de referencia de estilo (`uploads`): el worker extrae de ella el tema gráfico del video. */
  style_upload_id: z.string().trim().min(1).max(40).optional(),
  /** Look propio guardado en la cuenta: se aplica sin llamar a la visión. */
  custom_look_id: z.string().trim().min(1).max(40).optional(),
  /** Si hay referencia de estilo, guarda el tema extraído con este nombre. */
  save_look_as: z.string().trim().min(1).max(60).optional(),
})

export const createAiVideoInput = createStockVideoInput.omit({ visualMode: true, upload_ids: true, style_upload_id: true, custom_look_id: true, save_look_as: true }).extend({
  kind: z.literal('ai_video').default('ai_video'),
  image_model: z.string().trim().min(3).max(120).optional(),
  video_model: z.string().trim().min(3).max(120).optional(),
  visual_style: z.string().trim().min(2).max(40).optional(),
  /** animate = clips IA. ken_burns = solo paneo. presenter = avatar hablando + stock. */
  motion: z.enum(['animate', 'ken_burns', 'presenter']).optional(),
  /** Descripción de la persona. Obligatoria si motion=presenter y no hay avatar_id. */
  person: z.string().trim().max(2000).optional(),
  /** Lugar, ropa y fondo de partida para vestir al avatar en este video. */
  scenario: z.string().trim().max(2000).optional(),
  /** Avatar ya guardado. La cara se reusa; el escenario de este video la viste de nuevo. */
  avatar_id: z.string().trim().min(10).max(40).optional(),
})

export const reopenTargetSchema = z.enum([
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
])

export const reopenStageInput = z.object({
  video_id: z.string().min(10),
  target: reopenTargetSchema,
  video_model: z.string().trim().min(3).max(120).optional(),
  refresh_motion: z.boolean().optional(),
  /** Si false (default), Animar stills solo pide las tomas sin clip guardado. */
  rerun_all_clips: z.boolean().optional(),
  /** Reintento del storyboard: anima las tomas sin clip y sigue hasta el render. */
  clip_retry: z.boolean().optional(),
})

export const createRealEstateInput = z.object({
  kind: z.literal('real_estate').default('real_estate'),
  orientation: orientationSchema.default('vertical'),
  language: z.string().min(2).max(16).optional(),
  voice: z.string().trim().min(1).max(64).optional(),
  logo: z
    .string()
    .trim()
    .toLowerCase()
    .min(1)
    .max(24)
    .regex(/^[a-z0-9_-]+$/)
    .optional(),
  mode: productionModeSchema.optional(),
  music: z.string().trim().max(40).optional(),
  property: propertyInputSchema,
  upload_ids: z.array(z.string().min(10)).min(1).max(40),
  contact_url: z.string().trim().max(200).optional(),
  contact_phone: z.string().trim().max(40).optional(),
  bumper: z.enum(BUMPER_MODES).optional(),
  duration_sec: z.number().int().min(MIN_DURATION_SEC).max(MAX_DURATION_SEC).optional(),
  captionLook: captionLookSchema.optional(),
  bumperLook: bumperLookSchema.optional(),
})

export const createSocialPostInput = z.object({
  kind: z.literal('social_post').default('social_post'),
  prompt: z.string().trim().min(8).max(8000),
  format: z.enum(SOCIAL_FORMATS),
  postType: z.enum(['single', 'carousel']).default('single'),
  carouselKind: z.string().max(40).optional(),
  language: z.string().min(2).max(16).optional(),
  mode: productionModeSchema.optional(),
  logo: z
    .string()
    .trim()
    .toLowerCase()
    .min(1)
    .max(24)
    .regex(/^[a-z0-9_-]+$/)
    .optional(),
  upload_ids: z.array(z.string().min(10)).max(MAX_SOCIAL_SLIDES).optional(),
  contact_url: z.string().trim().max(200).optional(),
  contact_phone: z.string().trim().max(40).optional(),
  design: z.string().trim().max(24).optional(),
})

/** @deprecated use createStockVideoInput */
export const createNewsVideoInput = createStockVideoInput

export const updateStageInput = z.object({
  video_id: z.string().min(10),
  gate: reviewGateSchema.optional(),
  draft: z.union([
    videoDraftSchema,
    assetsDraftSchema,
    realEstateDraftSchema,
    socialDraftSchema,
    recordingDraftSchema,
  ]),
})

export const approveStageInput = z.object({
  video_id: z.string().min(10),
  gate: reviewGateSchema.default('script'),
})

export const sceneCaptionSchema = z.object({
  text: z.string(),
  startMs: z.number(),
  endMs: z.number(),
})

export const sceneManifestSchema = z.object({
  index: z.number(),
  narration: z.string(),
  visualQuery: z.string().optional(),
  onScreenTitle: z.string().optional(),
  durationSec: z.number(),
  videoPath: z.string().optional(),
  audioPath: z.string().optional(),
  stock: z
    .object({
      provider: z.enum(['pexels', 'pixabay']),
      id: z.string(),
      url: z.string(),
      author: z.string(),
      license: z.string().optional(),
    })
    .optional(),
  captions: z.array(sceneCaptionSchema).optional(),
})

export const videoManifestSchema = z.object({
  title: z.string(),
  summary: z.string(),
  language: z.string(),
  orientation: orientationSchema,
  kind: projectKindSchema.optional(),
  sourceUrl: z.string().optional(),
  sourceDomain: z.string().optional(),
  prompt: z.string().optional(),
  musicId: z.string().optional(),
  captionLook: captionLookSchema.optional(),
  bumperLook: bumperLookSchema.optional(),
  videoLook: videoLookKeySchema.optional(),
  scenes: z.array(sceneManifestSchema),
})

export type CreateStockVideoInput = z.input<typeof createStockVideoInput>
export type CreateAiVideoInput = z.input<typeof createAiVideoInput>
export type CreateRealEstateInput = z.input<typeof createRealEstateInput>
export type CreateSocialPostInput = z.input<typeof createSocialPostInput>
/** @deprecated */
export type CreateNewsVideoInput = CreateStockVideoInput
export type VideoDraft = z.infer<typeof videoDraftSchema>
export type AssetsDraft = z.infer<typeof assetsDraftSchema>
export type RealEstateDraft = z.infer<typeof realEstateDraftSchema>
export type SocialDraft = z.infer<typeof socialDraftSchema>
export type DraftScene = z.infer<typeof draftSceneSchema>
export type DraftStock = z.infer<typeof draftStockSchema>
export type ReviewGate = z.infer<typeof reviewGateSchema>
export type ReopenTarget = z.infer<typeof reopenTargetSchema>
export type MotionMode = 'animate' | 'ken_burns'
export type SceneManifest = z.infer<typeof sceneManifestSchema>
export type VideoManifest = z.infer<typeof videoManifestSchema>
export type PropertyInput = z.input<typeof propertyInputSchema>
