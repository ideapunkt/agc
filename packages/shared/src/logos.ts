import type PocketBase from 'pocketbase'

export type BrandLogo = {
  id: string
  key: string
  label: string
  file: string
}

export async function listBrandLogos(pb: PocketBase, accountId: string): Promise<BrandLogo[]> {
  const page = await pb.collection('brand_logos').getList(1, 50, {
    filter: `account = "${accountId}"`,
    sort: 'key',
  })
  return page.items.map((row) => ({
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
