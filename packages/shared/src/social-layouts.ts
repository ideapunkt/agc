export type SocialLayoutKey = 'bleed' | 'split' | 'editorial' | 'quote' | 'frame' | 'panel'
export type SocialPaletteKey = 'ink' | 'paper' | 'rust' | 'night'

export type SocialLayout = {
  key: SocialLayoutKey
  label: string
  note: string
}

export type SocialPalette = {
  key: SocialPaletteKey
  label: string
  note: string
}

export const SOCIAL_LAYOUT_CATALOG: SocialLayout[] = [
  { key: 'bleed', label: 'Foto a sangre', note: 'Imagen full, tipo encima' },
  { key: 'split', label: 'Partido', note: 'Foto + campo tipográfico' },
  { key: 'editorial', label: 'Editorial', note: 'Titular enorme, foto en banda' },
  { key: 'quote', label: 'Cita', note: 'Tipografía al centro' },
  { key: 'frame', label: 'Marco', note: 'Foto recuadrada, tipo abajo' },
  { key: 'panel', label: 'Ficha', note: 'Número grande + idea' },
]

export const SOCIAL_PALETTE_CATALOG: SocialPalette[] = [
  { key: 'night', label: 'Noche', note: 'Foto + velo oscuro' },
  { key: 'ink', label: 'Tinta', note: 'Negro, tipo papel' },
  { key: 'paper', label: 'Papel', note: 'Claro, tipo negro' },
  { key: 'rust', label: 'Óxido', note: 'Terracota AGC' },
]

export const DEFAULT_SOCIAL_LAYOUT: SocialLayoutKey = 'bleed'
export const DEFAULT_SOCIAL_PALETTE: SocialPaletteKey = 'night'

export function findSocialLayout(key?: string | null): SocialLayout {
  return (
    SOCIAL_LAYOUT_CATALOG.find((row) => row.key === key) ||
    SOCIAL_LAYOUT_CATALOG.find((row) => row.key === DEFAULT_SOCIAL_LAYOUT)!
  )
}

export function findSocialPalette(key?: string | null): SocialPalette {
  return (
    SOCIAL_PALETTE_CATALOG.find((row) => row.key === key) ||
    SOCIAL_PALETTE_CATALOG.find((row) => row.key === DEFAULT_SOCIAL_PALETTE)!
  )
}
