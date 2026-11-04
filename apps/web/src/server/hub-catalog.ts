import {
  COPY_VOICE_PRESETS,
  DEFAULT_IMAGE_MODEL_KEY,
  DEFAULT_MUSIC_KEY,
  DEFAULT_VIDEO_MODEL_KEY,
  DEFAULT_VOICE_KEY,
  DEFAULT_STYLE_KEY,
  IMAGE_MODEL_CATALOG,
  MUSIC_CATALOG,
  SOCIAL_LAYOUT_CATALOG,
  SOCIAL_SIZES,
  STYLE_CATALOG,
  VIDEO_MODEL_CATALOG,
  VOICE_CATALOG,
  listAccountAvatars,
  listBrandLogos,
  listCustomLooks,
  parseBumperLook,
} from '@agc/shared'
import type { RecordModel } from 'pocketbase'
import type { HubCatalog } from '@/components/CreateProjectHub'
import type { authService } from '@/server/pb'

type Pb = Awaited<ReturnType<typeof authService>>

/** Catálogo que alimenta los formularios de creación (voces, música, modelos, logos, looks propios). */
export async function loadHubCatalog(pb: Pb, accountId: string, profile: RecordModel): Promise<HubCatalog> {
  let logos: Awaited<ReturnType<typeof listBrandLogos>> = []
  try {
    logos = await listBrandLogos(pb, accountId)
  } catch {
    logos = []
  }
  const catalog: HubCatalog = {
    logos: logos.map((logo) => ({ id: logo.id, key: logo.key, label: logo.label })),
    voices: VOICE_CATALOG.map((voice) => ({
      key: voice.key,
      label: voice.label,
      note: voice.note,
    })),
    defaultVoice: DEFAULT_VOICE_KEY,
    music: MUSIC_CATALOG.map((track) => ({
      key: track.key,
      label: track.label,
      note: track.note,
    })),
    defaultMusic: DEFAULT_MUSIC_KEY,
    imageModels: IMAGE_MODEL_CATALOG.map((model) => ({
      key: model.key,
      label: model.label,
      note: model.note,
    })),
    defaultImageModel: DEFAULT_IMAGE_MODEL_KEY,
    videoModels: VIDEO_MODEL_CATALOG.map((model) => ({
      key: model.key,
      label: model.label,
      note: model.note,
    })),
    defaultVideoModel: DEFAULT_VIDEO_MODEL_KEY,
    visualStyles: STYLE_CATALOG.map((style) => ({
      key: style.key,
      label: style.label,
      note: style.note,
    })),
    defaultVisualStyle: DEFAULT_STYLE_KEY,
    defaultContactUrl: String(profile.contact_url || ''),
    defaultContactPhone: String(profile.contact_phone || ''),
    formats: Object.entries(SOCIAL_SIZES).map(([key, size]) => ({
      key,
      label: `${size.label} · ${size.width}×${size.height}`,
    })),
    socialLayouts: SOCIAL_LAYOUT_CATALOG.map((row) => ({
      key: row.key,
      label: row.label,
      note: row.note,
    })),
    copyVoices: COPY_VOICE_PRESETS.map((preset) => ({
      key: preset.key,
      label: preset.label,
      note: preset.note,
    })),
    avatars: await loadAvatars(pb, accountId),
    customLooks: await loadCustomLooks(pb, accountId),
    brandName: String(profile.brand_name || 'agc'),
    defaultBumperLook: parseBumperLook(profile.bumper_look),
  }
  return catalog
}

async function loadCustomLooks(pb: Awaited<ReturnType<typeof authService>>, accountId: string) {
  try {
    const rows = await listCustomLooks(pb, accountId)
    return rows.map((row) => ({ id: row.id, name: row.name }))
  } catch {
    // La colección no existe hasta que corra la migración 017.
    return []
  }
}

async function loadAvatars(pb: Awaited<ReturnType<typeof authService>>, accountId: string) {
  try {
    const rows = await listAccountAvatars(pb, accountId)
    return rows.map((row) => ({ id: row.id, name: row.name, person: row.person }))
  } catch {
    return []
  }
}
