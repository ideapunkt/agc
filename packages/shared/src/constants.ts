export const APP_NAME = 'agc'
export const API_KEY_PREFIX = 'agc_'
export const TARGET_DURATION_MIN = 20
export const TARGET_DURATION_MAX = 240
export const MAX_NARRATION_WORDS = 145
export const MIN_NARRATION_WORDS = 100
export const COOKIE_NAME = 'agc_session'
export const SLUG_ALPHABET = 'abcdefghijkmnopqrstuvwxyz23456789'

export const PROJECT_KINDS = [
  'stock_video',
  'ai_video',
  'real_estate',
  'social_post',
  'recording',
] as const

export type ProjectKind = (typeof PROJECT_KINDS)[number]

export const VIDEO_STAGES = [
  'queued',
  'fetch',
  'script',
  'awaiting_review',
  'assets',
  'photos',
  'copy',
  'layout',
  'images',
  'ai_clips',
  'tts',
  'render',
  'ready',
  'failed',
] as const

export type VideoStatus = (typeof VIDEO_STAGES)[number]
export type Orientation = 'horizontal' | 'vertical'
export const STOCK_CHOICES = 4
export const MAX_SOCIAL_SLIDES = 20

export const SOCIAL_FORMATS = [
  'instagram_feed',
  'instagram_story',
  'linkedin',
  'x',
  'facebook',
  'tiktok_cover',
] as const

export type SocialFormat = (typeof SOCIAL_FORMATS)[number]

export const SOCIAL_SIZES: Record<SocialFormat, { width: number; height: number; label: string }> = {
  instagram_feed: { width: 1080, height: 1350, label: 'Instagram feed 4:5' },
  instagram_story: { width: 1080, height: 1920, label: 'Instagram story 9:16' },
  linkedin: { width: 1200, height: 627, label: 'LinkedIn' },
  x: { width: 1200, height: 675, label: 'X / Twitter' },
  facebook: { width: 1200, height: 630, label: 'Facebook' },
  tiktok_cover: { width: 1080, height: 1920, label: 'TikTok cover' },
}

export const COPY_VOICE_PRESETS = [
  { key: 'rory_sutherland', label: 'Rory Sutherland', note: 'Behavioral, contrarian, witty' },
  { key: 'luxury_broker', label: 'Luxury broker', note: 'Warm, precise, aspirational' },
  { key: 'straight_facts', label: 'Straight facts', note: 'Clear amenities and numbers' },
  { key: 'storyteller', label: 'Storyteller', note: 'Lifestyle narrative' },
] as const
