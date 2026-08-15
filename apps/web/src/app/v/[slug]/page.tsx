import { notFound } from 'next/navigation'
import { authService } from '@/server/pb'

export default async function WatchPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const pb = await authService()
  let video
  try {
    video = await pb.collection('videos').getFirstListItem(`slug = "${slug}" && status = "ready"`)
  } catch {
    notFound()
  }

  const isPost = String(video.kind || 'stock_video') === 'social_post'

  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <p className="font-mono text-xs text-accent uppercase">{isPost ? 'post' : video.orientation}</p>
      <h1 className="mt-2 max-w-3xl text-3xl font-semibold text-balance">
        {video.source_title || 'Listo'}
      </h1>
      {video.source_url ? (
        <p className="mt-2 text-sm text-muted">
          Fuente:{' '}
          <a href={video.source_url} className="text-accent">
            {video.source_url}
          </a>
        </p>
      ) : video.prompt ? (
        <p className="mt-2 max-w-2xl text-sm text-muted">{video.prompt}</p>
      ) : null}

      {isPost ? (
        <div className="mt-8 flex flex-wrap gap-3">
          <a
            href={`/api/v/${slug}/download?kind=zip`}
            className="bg-primary px-5 py-3 font-semibold text-white"
          >
            Descargar placas (ZIP)
          </a>
        </div>
      ) : (
        <>
          <div className="mt-8 overflow-hidden border border-line bg-black">
            <video
              controls
              playsInline
              preload="metadata"
              className="mx-auto max-h-[80vh] w-full"
              src={`/api/v/${slug}/file`}
            />
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <a href={`/api/v/${slug}/download`} className="bg-primary px-5 py-3 font-semibold text-white">
              Descargar MP4
            </a>
            <a href={`/api/v/${slug}/captions`} className="border border-line px-5 py-3">
              Descargar SRT
            </a>
          </div>
        </>
      )}

      {video.summary ? (
        <p className="mt-8 max-w-2xl leading-relaxed whitespace-pre-line text-muted">{video.summary}</p>
      ) : null}
    </main>
  )
}
