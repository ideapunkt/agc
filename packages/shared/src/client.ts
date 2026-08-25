/** Exports seguros para Client Components (sin node:crypto ni PocketBase). */
export { DEFAULT_DURATION_SEC, DURATION_PRESETS } from './duration'
export { MAX_SOCIAL_SLIDES } from './constants'
export { SOCIAL_LAYOUT_CATALOG, SOCIAL_PALETTE_CATALOG } from './social-layouts'
export {
  VIDEO_MODEL_CATALOG,
  DEFAULT_VIDEO_MODEL_KEY,
  findVideoModel,
  videoModelShortLabel,
} from './models'
export type {
  SocialLayout,
  SocialLayoutKey,
  SocialPalette,
  SocialPaletteKey,
} from './social-layouts'
export type { SocialDraft, ReopenTarget } from './schemas'
