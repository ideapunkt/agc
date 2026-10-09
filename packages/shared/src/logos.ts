import type PocketBase from 'pocketbase'

export type BrandLogo = {
  id: string
  key: string
  label: string
  file: string
}

export async function listBrandLogos(pb: PocketBase, accountId: string): Promise<BrandLogo[]> {
  const rows = await pb.collection('brand_logos').getFullList({
    filter: `account = "${accountId}"`,
    sort: '-created',
  })
  return rows.map((row) => ({
    id: row.id,
    key: String(row.key),
    label: String(row.label || row.key),
    file: String(row.file || ''),
  }))
}

export async function getBrandLogo(
  pb: PocketBase,
  accountId: string,
  key: string,
): Promise<(BrandLogo & { record: Record<string, unknown> }) | null> {
  const normalized = key.trim().toLowerCase()
  if (!normalized) return null
  try {
    const row = await pb
      .collection('brand_logos')
      .getFirstListItem(`account = "${accountId}" && key = "${normalized}"`)
    return {
      id: row.id,
      key: String(row.key),
      label: String(row.label || row.key),
      file: String(row.file || ''),
      record: row,
    }
  } catch {
    return null
  }
}

export async function getBrandLogoById(
  pb: PocketBase,
  accountId: string,
  id: string,
): Promise<BrandLogo | null> {
  const normalized = id.trim()
  if (!normalized) return null
  try {
    const row = await pb
      .collection('brand_logos')
      .getFirstListItem(`account = "${accountId}" && id = "${normalized}"`)
    return {
      id: row.id,
      key: String(row.key),
      label: String(row.label || row.key),
      file: String(row.file || ''),
    }
  } catch {
    return null
  }
}
