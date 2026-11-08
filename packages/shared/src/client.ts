export type { ProductionProgress, ProductionQueue, ProgressLine } from './progress'

/** Exports seguros para Client Components (sin node:crypto ni PocketBase). */
export {
  DEFAULT_DURATION_SEC,
  DURATION_PRESETS,
  nativeClipSec,
  scenePlan,
  formatDurationLabel,
  REAL_ESTATE_MAX_TOUR_PHOTOS,
  realEstateTourDurationSec,
} from './duration'
export { DEFAULT_VISUAL_MODE, estimateVisualMode, isMotionVisualMode, MAX_AI_SCENES, IMPLEMENTED_VISUAL_MODES, VISUAL_MODE_CATALOG } from './templates'
export type { VisualMode } from './templates'
export {
  includedTourPhotos,
  REAL_ESTATE_ZONES,
  sortPhotosByZone,
  zoneLabel,
  zoneRank,
} from './real-estate'
export type { RealEstateZone } from './real-estate'
export { MAX_SOCIAL_SLIDES } from './constants'
export {
  CAPTION_FONTS,
  CAPTION_PLACEMENTS,
  DEFAULT_CAPTION_LOOK,
  captionFontPx,
  captionLookFromFields,
  canvasSize,
  findCaptionFont,
  findCaptionPlacement,
  parseCaptionLook,
} from './captions'
export type { CaptionLook } from './captions'
export {
  BUMPER_CATALOG,
  BUMPER_COLOR_PRESETS,
  DEFAULT_BUMPER_LOOK,
  bumperInkColor,
  bumperLogoPx,
  bumperContactPx,
  bumperLookFromFields,
  parseBumperLook,
} from './branding'
export type { BumperLook, BumperMode } from './branding'
export {
  VIDEO_LOOK_CATALOG,
  DEFAULT_VIDEO_LOOK_KEY,
  findVideoLook,
  parseVideoLookKey,
  remotionLookProps,
} from './looks'
export type { VideoLook, VideoLookKey } from './looks'
export {
  MUSIC_CATALOG,
  MUSIC_MOODS,
  DEFAULT_MUSIC_KEY,
  findMusic,
  musicPreviewPath,
} from './music'
export type { MusicMood, MusicTrack } from './music'
export { SOCIAL_LAYOUT_CATALOG, SOCIAL_PALETTE_CATALOG } from './social-layouts'
export {
  VIDEO_MODEL_CATALOG,
  DEFAULT_VIDEO_MODEL_KEY,
  fallbackVideoModel,
  findVideoModel,
  videoModelShortLabel,
} from './models'
export type {
  SocialLayout,
  SocialLayoutKey,
  SocialPalette,
  SocialPaletteKey,
} from './social-layouts'
export type { SocialDraft, ReopenTarget, RealEstateDraft } from './schemas'
export { applyFieldText, BLEND_MODES, fieldText, SCENE_FIELDS } from './scene-fields'
export type { SceneField } from './scene-fields'
export { OVERLAY_ANCHORS, OVERLAY_TYPES } from './overlays'
export { COMPOSITION_MODES, recordingDraftSchema } from './recording'
export type { RecordingDraft, SegmentSpec } from './recording'
export { cuesToSrt, wordsToCues } from './recording-captions'
export { overlaysToFrames, normalizeOverlays } from './overlays'
export { segmentsToFrames } from './recording'
export { SCENE_TYPE_CATALOG } from './templates'
export type { SceneType } from './templates'

export { AREA_MAP_SIZE, areaMapHalfExtent, distanceM, fitZoom, mercatorPx, offsetPx } from './geo'
export type { LatLng } from './geo'
