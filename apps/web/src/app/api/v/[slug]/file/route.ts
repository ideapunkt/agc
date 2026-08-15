import { streamVideoFile } from '@/server/files'

export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params
  return streamVideoFile(req, slug, 'mp4', false)
}
