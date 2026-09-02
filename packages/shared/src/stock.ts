import { STOCK_CHOICES } from './constants'

export type StockCandidate = {
  provider: 'pexels' | 'pixabay'
  id: string
  url: string
  downloadUrl: string
  previewUrl: string
  previewVideoUrl?: string
  author: string
  license: string
}

const TEXT_HEAVY =
  /\b(animation|animated|illustration|typography|kinetic|whiteboard|infographic|motion\s*graphics?|text\s*overlay|savings\s*animation|finance\s*and\s*savings|2d|3d\s*render|ui\s*mock)\b/i

export async function findStockCandidate(
  query: string,
  orientation: 'horizontal' | 'vertical',
  excludeIds: string[] = [],
): Promise<StockCandidate | null> {
  const [first] = await findStockCandidates(query, orientation, { limit: 1, excludeIds })
  return first ?? null
}

function stockFetchSignal(extra?: AbortSignal) {
  const timeout = AbortSignal.timeout(20_000)
  return extra ? AbortSignal.any([timeout, extra]) : timeout
}

export async function findStockCandidates(
  query: string,
  orientation: 'horizontal' | 'vertical',
  opts: { limit?: number; excludeIds?: string[]; signal?: AbortSignal } = {},
): Promise<StockCandidate[]> {
  const limit = opts.limit ?? STOCK_CHOICES
  const exclude = new Set(opts.excludeIds ?? [])
  const out: StockCandidate[] = []
  const signal = stockFetchSignal(opts.signal)

  for (const page of [1, 2, 3]) {
    for (const candidate of await searchPexelsPage(query, orientation, page, signal)) {
      if (exclude.has(candidate.id) || out.some((row) => row.id === candidate.id)) continue
      out.push(candidate)
      if (out.length >= limit) return out
    }
  }
  for (const candidate of await searchPixabayPage(query, orientation, signal)) {
    if (exclude.has(candidate.id) || out.some((row) => row.id === candidate.id)) continue
    out.push(candidate)
    if (out.length >= limit) return out
  }
  return out
}

async function searchPexelsPage(
  query: string,
  orientation: 'horizontal' | 'vertical',
  page: number,
  signal?: AbortSignal,
): Promise<StockCandidate[]> {
  const key = process.env.PEXELS_API_KEY
  if (!key) return []
  const url = new URL('https://api.pexels.com/videos/search')
  url.searchParams.set('query', query)
  url.searchParams.set('orientation', orientation === 'vertical' ? 'portrait' : 'landscape')
  url.searchParams.set('per_page', '15')
  url.searchParams.set('page', String(page))
  url.searchParams.set('size', 'medium')
  const res = await fetch(url, { headers: { Authorization: key }, signal })
  if (!res.ok) return []
  const data = (await res.json()) as {
    videos?: {
      id: number
      duration?: number
      user?: { name?: string }
      url?: string
      image?: string
      video_files?: { quality?: string; width?: number; height?: number; link?: string }[]
    }[]
  }
  const ranked = [...(data.videos ?? [])]
    .filter((v) => !looksTextHeavy(`${v.url || ''} ${v.image || ''}`))
    .sort((a, b) => {
      const score = (d: number) => (d >= 4 && d <= 30 ? 0 : Math.abs(d - 12))
      return score(a.duration ?? 0) - score(b.duration ?? 0)
    })

  const out: StockCandidate[] = []
  for (const video of ranked) {
    const files = video.video_files ?? []
    const file = pickFile(files, orientation)
    if (!file?.link) continue
    const preview = pickPreviewFile(files)
    out.push({
      provider: 'pexels',
      id: String(video.id),
      url: video.url || '',
      downloadUrl: file.link,
      previewUrl: video.image || '',
      previewVideoUrl: preview?.link || file.link,
      author: video.user?.name || 'Pexels',
      license: 'Pexels License',
    })
  }
  return out
}

async function searchPixabayPage(
  query: string,
  orientation: 'horizontal' | 'vertical',
  signal?: AbortSignal,
): Promise<StockCandidate[]> {
  const key = process.env.PIXABAY_API_KEY
  if (!key) return []
  const url = new URL('https://pixabay.com/api/videos/')
  url.searchParams.set('key', key)
  url.searchParams.set('q', query)
  url.searchParams.set('per_page', '15')
  url.searchParams.set('safesearch', 'true')
  url.searchParams.set('orientation', orientation === 'vertical' ? 'vertical' : 'horizontal')
  const res = await fetch(url, { signal })
  if (!res.ok) return []
  const data = (await res.json()) as {
    hits?: {
      id: number
      duration?: number
      pageURL?: string
      tags?: string
      user?: string
      videos?: Record<string, { url?: string; width?: number; height?: number; thumbnail?: string }>
    }[]
  }
  const ranked = [...(data.hits ?? [])]
    .filter((h) => !looksTextHeavy(`${h.pageURL || ''} ${h.tags || ''}`))
    .sort((a, b) => (b.duration ?? 0) - (a.duration ?? 0))

  const out: StockCandidate[] = []
  for (const hit of ranked) {
    const small = hit.videos?.small
    const tiny = hit.videos?.tiny
    const medium = hit.videos?.medium
    const file = small || tiny || medium
    if (!file?.url) continue
    out.push({
      provider: 'pixabay',
      id: String(hit.id),
      url: hit.pageURL || '',
      downloadUrl: file.url,
      previewUrl: tiny?.thumbnail || small?.thumbnail || file.thumbnail || '',
      previewVideoUrl: tiny?.url || file.url,
      author: hit.user || 'Pixabay',
      license: 'Pixabay License',
    })
  }
  return out
}

function looksTextHeavy(haystack: string) {
  return TEXT_HEAVY.test(haystack)
}

function pickFile(
  files: { quality?: string; width?: number; height?: number; link?: string }[],
  orientation: 'horizontal' | 'vertical',
) {
  const oriented = files.filter((f) => {
    const w = f.width ?? 0
    const h = f.height ?? 0
    if (!w || !h) return false
    return orientation === 'vertical' ? h >= w : w >= h
  })
  const pool = oriented.length ? oriented : files
  const targetW = orientation === 'vertical' ? 720 : 1280
  return [...pool].sort((a, b) => {
    const score = (f: (typeof files)[number]) => {
      const w = f.width ?? 0
      const oversize = w > 1280 ? 5000 : 0
      const quality = f.quality === 'sd' ? -80 : f.quality === 'hd' ? -40 : 0
      return Math.abs(w - targetW) + oversize + quality
    }
    return score(a) - score(b)
  })[0]
}

function pickPreviewFile(
  files: { quality?: string; width?: number; height?: number; link?: string }[],
) {
  return [...files]
    .filter((f) => f.link)
    .sort((a, b) => (a.width ?? 9999) - (b.width ?? 9999))[0]
}
