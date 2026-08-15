import { streamVideoFile } from '@/server/files'

export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params
  const kind = new URL(req.url).searchParams.get('kind') === 'zip' ? 'zip' : 'mp4'
  return streamVideoFile(req, slug, kind, true)
}
