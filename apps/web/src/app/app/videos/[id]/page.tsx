import { notFound } from 'next/navigation'
import {
  SOCIAL_SIZES,
  findVoice,
  formatDurationLabel,
  includedTourPhotos,
  isKenBurnsVideoModel,
  listBrandLogos,
  listVideoUploads,
  findVideoLook,
  parseBumperLook,
  parseCaptionLook,
  recordingDraftSchema,
  sceneWantsMotion,
  type AssetsDraft,
  type ProductionProgress,
  type RealEstateDraft,
  type SocialDraft,
  type SocialFormat,
  type VideoDraft,
} from '@agc/shared'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'
import { ScriptReviewForm } from '@/components/ScriptReviewForm'
import { RecordingReviewForm } from '@/components/RecordingReviewForm'
import { MotionReviewForm } from '@/components/MotionReviewForm'
import { AssetsReviewForm } from '@/components/AssetsReviewForm'
import { PhotoOrderForm } from '@/components/PhotoOrderForm'
import { CopyVariantsForm } from '@/components/CopyVariantsForm'
import { SocialLayoutForm } from '@/components/SocialLayoutForm'
import { ProductionSteps } from '@/components/ProductionSteps'
import { ProductionConsole } from '@/components/ProductionConsole'
import { ReopenProduction } from '@/components/ReopenProduction'
import { VideoProgressPoller } from '@/components/VideoProgressPoller'
import { CaptionLookEditor } from '@/components/CaptionLookEditor'
import { BumperLookEditor } from '@/components/BumperLookEditor'
import { VideoLookEditor } from '@/components/VideoLookEditor'
import { ProjectControls } from '@/components/ProjectControls'
import { ClipRetryForm } from '@/components/ClipRetryForm'
import { loadProductionQueue } from '@/server/queue'

export default async function VideoDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{
    saved?: string
    approved?: string
    error?: string
    restarted?: string
    reopened?: string
    captions?: string
    resumed?: string
    stopped?: string
  }>
}) {
  const { account } = await requireAccount()
  const { id } = await params
  const q = await searchParams
  const pb = await authService()

  let video
  try {
    video = await pb.collection('videos').getFirstListItem(
      `id = "${id}" && account = "${account.accountId}"`,
    )
  } catch {
    notFound()
  }

  const kind = String(video.kind || 'stock_video')
  const isPost = kind === 'social_post'
  const gate = String(video.review_gate || '')
  const reviewing = video.status === 'awaiting_review' && Boolean(video.draft)
  const processing = !['ready', 'failed', 'awaiting_review'].includes(String(video.status))
  const queue = processing
    ? await loadProductionQueue(pb, account.accountId, id)
    : { pendingAhead: 0, blocking: null }
  const voice = findVoice(String(video.voice_id || ''))
  const postSpec = (video.post_spec || {}) as { format?: SocialFormat }
  const size = postSpec.format ? SOCIAL_SIZES[postSpec.format] : undefined
  const zipFile = String(video.output_zip || '')
  const aiDraft = kind === 'ai_video' ? (video.draft as VideoDraft | undefined) : undefined
  const kenBurns = isKenBurnsVideoModel(String(video.video_model || ''))
  const canReopen = Boolean(video.draft)
  const videoDraft = video.draft as VideoDraft | AssetsDraft | RealEstateDraft | undefined
  const captionLook = parseCaptionLook(
    (videoDraft as { captionLook?: unknown } | undefined)?.captionLook ||
      (video.manifest as { captionLook?: unknown } | undefined)?.captionLook,
  )
  const bumperLook = parseBumperLook(
    (videoDraft as { bumperLook?: unknown } | undefined)?.bumperLook ||
      (video.manifest as { bumperLook?: unknown } | undefined)?.bumperLook,
  )
  const videoLook = findVideoLook(
    String(
      (videoDraft as { videoLook?: unknown } | undefined)?.videoLook ||
        (video.manifest as { videoLook?: unknown } | undefined)?.videoLook ||
        '',
    ),
  )
  const bumperMode = String(
    (video.manifest as { bumper?: unknown } | undefined)?.bumper || video.bumper || 'out',
  )
  const captionSample = firstNarration(videoDraft)
  const captionPoster = firstPoster(videoDraft)
  const canEditCaptions =
    !isPost && (reviewing || video.status === 'ready' || video.status === 'failed')
  const canEditBumper = !isPost && reviewing && bumperMode !== 'none'
  const canEditLook = kind === 'stock_video' && reviewing
  let socialUploads: { id: string; label: string }[] = []
  if (isPost) {
    try {
      socialUploads = (await listVideoUploads(pb, id)).map((row) => ({
        id: row.id,
        label: row.label || row.fileName || '',
      }))
    } catch {
      socialUploads = []
    }
  }
  let bumperLogos: { id: string; key: string; label: string }[] = []
  if (canEditBumper) {
    try {
      bumperLogos = (await listBrandLogos(pb, account.accountId)).map((logo) => ({
        id: logo.id,
        key: logo.key,
        label: logo.label,
      }))
    } catch {
      bumperLogos = []
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-6 py-12">
      <a href="/app" className="font-mono text-xs text-accent">
        ← Proyectos
      </a>
      <p className="mt-6 font-mono text-xs tracking-[0.16em] text-accent uppercase">
        {kind} · {video.mode || 'auto'} · {video.status}
        {gate ? ` · gate ${gate}` : ''}
      </p>
      <h1 className="mt-2 text-3xl font-semibold text-balance">
        {video.source_title || String(video.prompt || '').slice(0, 120) || video.slug}
      </h1>
      <p className="mt-2 font-mono text-sm text-muted">
        {isPost ? size?.label || 'post' : video.orientation}
        {voice && !isPost ? ` · ${voice.label}` : ''}
        {kind === 'ai_video' && (video.draft as VideoDraft | undefined)?.visualStyle
          ? ` · ${(video.draft as VideoDraft).visualStyle}`
          : ''}
        {kind === 'stock_video' ? ` · ${videoLook.label}` : ''}
        {(video.draft as VideoDraft | undefined)?.targetDurationSec
          ? ` · ${formatDurationLabel((video.draft as VideoDraft).targetDurationSec!)}`
          : ''}
        {' · '}
        {video.slug}
        {video.stage ? ` · ${video.stage}` : ''}
      </p>
      <ProductionSteps
        current={String(video.status)}
        reviewGate={gate || undefined}
        mode={String(video.mode || 'auto')}
        kind={kind}
        presenter={(video.draft as VideoDraft | undefined)?.motionIntent === 'presenter'}
      />

      {q.saved ? (
        <p className="mt-6 border border-line bg-surface px-4 py-3 text-sm">Cambios guardados.</p>
      ) : null}
      {q.approved ? (
        <p className="mt-6 border border-line bg-surface px-4 py-3 text-sm">
          Aprobado.{' '}
          {isPost
            ? 'Fotos + render de placas: 1–3 minutos'
            : kind === 'ai_video'
              ? 'Siguiente: stills, prompts de animación o clips IA + voz'
              : 'Voz + render tarda 5–12 minutos'}
          ; el log de abajo se mueve mientras trabaja.
        </p>
      ) : null}
      {q.restarted ? (
        <p className="mt-6 border border-line bg-surface px-4 py-3 text-sm">
          Reencolado. El modelo de video vuelve a animar las stills que faltan; guión y prompts
          de movimiento siguen iguales.
        </p>
      ) : null}
      {q.reopened ? (
        <p className="mt-6 border border-line bg-surface px-4 py-3 text-sm">
          Etapa reabierta. Guión e imágenes se conservan salvo que las edites.
        </p>
      ) : null}
      {q.captions && processing ? (
        <p className="mt-6 border border-line bg-surface px-4 py-3 text-sm">
          Requemando subtítulos. No se vuelve a generar voz ni clips; el log de abajo se mueve.
        </p>
      ) : null}
      {q.resumed ? (
        <p className="mt-6 border border-line bg-surface px-4 py-3 text-sm">
          Todavía no había SRT. Seguimos con clips y voz usando este estilo de subtítulos.
        </p>
      ) : null}
      {q.stopped ? (
        <p className="mt-6 border border-line bg-surface px-4 py-3 text-sm">
          Producción detenida. El worker suelta el job. Abajo podés reabrir una etapa o borrar el
          proyecto.
        </p>
      ) : null}
      {q.error ? (
        <p className="mt-6 border border-primary/40 bg-surface px-4 py-3 text-sm text-primary">
          {q.error}
        </p>
      ) : null}

      {processing ? (
        <>
          <ProjectControls
            videoId={video.id}
            kind={kind}
            status={String(video.status)}
            hasDraft={Boolean(video.draft)}
          />
          <VideoProgressPoller videoId={video.id} status={String(video.status)} />
          <ProductionConsole
            videoId={video.id}
            status={String(video.status)}
            videoModel={String(video.video_model || '')}
            initialProgress={(video.progress || null) as ProductionProgress | null}
            initialQueue={queue}
          />
        </>
      ) : null}

      {reviewing && (gate === 'script' || gate === 'scene_images' || gate === 'clips') ? (
        <div className="mt-10">
          <ScriptReviewForm
            videoId={video.id}
            draft={video.draft as VideoDraft}
            kind={kind}
            gate={gate}
            videoModel={String(video.video_model || '')}
            bumper={String(video.bumper || '')}
            orientation={(video.orientation as 'horizontal' | 'vertical') || 'vertical'}
          />
        </div>
      ) : reviewing && gate === 'overlays' ? (
        <div className="mt-10">
          <RecordingReviewForm
            videoId={video.id}
            draft={recordingDraftSchema.parse(video.draft)}
            look={videoLook.key}
            vertical={video.orientation !== 'horizontal'}
          />
        </div>
      ) : reviewing && gate === 'motion' ? (
        <div className="mt-10">
          <MotionReviewForm
            videoId={video.id}
            draft={video.draft as VideoDraft}
            videoModel={String(video.video_model || '')}
          />
        </div>
      ) : reviewing && gate === 'assets' ? (
        <div className="mt-10">
          <AssetsReviewForm videoId={video.id} draft={video.draft as AssetsDraft} />
        </div>
      ) : reviewing && gate === 'photo_order' ? (
        <div className="mt-10">
          <PhotoOrderForm
            videoId={video.id}
            draft={video.draft as RealEstateDraft}
            bumper={String(video.bumper || '')}
            levels={String((video.property as { levels?: string } | null)?.levels || '')}
          />
        </div>
      ) : reviewing && gate === 'copy' ? (
        <div className="mt-10">
          <CopyVariantsForm
            videoId={video.id}
            draft={video.draft as RealEstateDraft}
            bumper={String(video.bumper || '')}
          />
        </div>
      ) : reviewing && gate === 'layout' ? (
        <div className="mt-10">
          <SocialLayoutForm
            videoId={video.id}
            draft={video.draft as SocialDraft}
            sizeLabel={size?.label}
            uploads={socialUploads}
          />
        </div>
      ) : processing ? (
        video.summary ? (
          <p className="mt-8 max-w-2xl text-sm leading-relaxed text-muted">{video.summary}</p>
        ) : null
      ) : (
        <section className="mt-10 space-y-4 border border-line bg-surface p-6">
          <p className="text-sm text-muted">
            {video.status === 'ready'
              ? isPost
                ? 'Placas listas.'
                : 'Video listo.'
              : video.error || 'Falló la producción.'}
          </p>
          {video.status === 'ready' && !isPost ? (
            <div className="overflow-hidden border border-line bg-black">
              <video
                controls
                playsInline
                preload="metadata"
                className="mx-auto max-h-[70vh] w-full"
                src={`/api/v/${video.slug}/file`}
              />
            </div>
          ) : null}
          {video.summary ? (
            <div>
              <p className="font-mono text-xs text-muted">{isPost ? 'Caption' : 'Resumen'}</p>
              <p className="mt-2 leading-relaxed whitespace-pre-line">{video.summary}</p>
            </div>
          ) : null}
          {video.status === 'ready' ? (
            isPost ? (
              zipFile ? (
                <a
                  href={`/api/v/${video.slug}/download?kind=zip`}
                  className="inline-block bg-primary px-5 py-3 text-sm font-semibold text-white"
                >
                  Descargar placas (ZIP)
                </a>
              ) : null
            ) : (
              <a
                href={`/v/${video.slug}`}
                className="inline-block bg-primary px-5 py-3 text-sm font-semibold text-white"
              >
                Ver / descargar
              </a>
            )
          ) : null}
        </section>
      )}

      {canEditLook || canEditBumper || canEditCaptions ? (
        <details className="mt-10 border border-line bg-surface p-6">
          <summary className="cursor-pointer font-mono text-sm text-accent">
            Ajustes de estilo: look, cortinilla y subtítulos
          </summary>
          <div className="mt-2 space-y-10">
      {canEditLook ? (
        <div className="mt-10">
          <VideoLookEditor
            orientation={video.orientation === 'horizontal' ? 'horizontal' : 'vertical'}
            defaultLook={videoLook.key}
            action={`/api/videos/${video.id}/look`}
            showSubmit
            submitLabel="Guardar look"
          />
        </div>
      ) : null}

      {canEditBumper ? (
        <div className="mt-10">
          <BumperLookEditor
            orientation={video.orientation === 'horizontal' ? 'horizontal' : 'vertical'}
            defaultLook={bumperLook}
            logos={bumperLogos}
            logoKey={String(video.logo_key || '')}
            contactUrl={String(
              (video.manifest as { contactUrl?: unknown } | undefined)?.contactUrl || '',
            )}
            contactPhone={String(
              (video.manifest as { contactPhone?: unknown } | undefined)?.contactPhone || '',
            )}
            previewKind={bumperMode === 'in_out' ? 'in' : 'out'}
            action={`/api/videos/${video.id}/bumper`}
            showSubmit
            submitLabel="Guardar cortinilla"
          />
        </div>
      ) : null}

      {canEditCaptions ? (
        <div className="mt-10">
          <CaptionLookEditor
            orientation={video.orientation === 'horizontal' ? 'horizontal' : 'vertical'}
            defaultLook={captionLook}
            sampleText={captionSample}
            posterUrl={captionPoster}
            action={`/api/videos/${video.id}/captions`}
            showSubmit
            submitLabel={
              video.status !== 'ready' && video.status !== 'failed'
                ? 'Guardar estilo'
                : video.srt
                  ? 'Aplicar al video (sin rehacer voz)'
                  : 'Continuar producción con este estilo'
            }
          />
        </div>
      ) : null}
          </div>
        </details>
      ) : null}

      {aiDraft?.scenes?.length &&
      (video.status === 'ready' ||
        video.status === 'failed' ||
        video.status === 'render' ||
        video.status === 'tts') ? (
        <AiStoryboard
          videoId={video.id}
          draft={aiDraft}
          kenBurns={kenBurns}
          videoModel={String(video.video_model || '')}
        />
      ) : null}

      {!processing || canReopen ? (
        <h2 className="mt-14 border-t border-line pt-6 font-mono text-xs tracking-[0.18em] text-accent uppercase">
          Más acciones
        </h2>
      ) : null}

      {!processing ? (
        <ProjectControls
          videoId={video.id}
          kind={kind}
          status={String(video.status)}
          hasDraft={Boolean(video.draft)}
        />
      ) : null}

      {canReopen ? (
        <ReopenProduction
          videoId={video.id}
          kind={kind}
          videoModel={String(video.video_model || '')}
          currentGate={gate || undefined}
          presenter={aiDraft?.motionIntent === 'presenter'}
        />
      ) : null}
    </main>
  )
}

function firstNarration(draft: VideoDraft | AssetsDraft | RealEstateDraft | undefined) {
  if (!draft) return ''
  if ('copyVariants' in draft && draft.copyVariants?.length) {
    return (
      draft.copyVariants.find((row) => row.key === draft.selectedCopyKey)?.narration ||
      draft.copyVariants[0]?.narration ||
      ''
    )
  }
  return draft.scenes?.[0]?.narration || ''
}

function firstPoster(draft: VideoDraft | AssetsDraft | RealEstateDraft | undefined) {
  if (!draft) return undefined
  if ('photos' in draft && draft.photos?.length) {
    const photo = includedTourPhotos(draft.photos)[0] || draft.photos[0]
    return photo ? `/api/uploads/${photo.uploadId}/file?thumb=400x400` : undefined
  }
  if (!draft.scenes?.length) return undefined
  for (const scene of draft.scenes) {
    if ('imageUrl' in scene && scene.imageUrl) return scene.imageUrl
    if ('stock' in scene && scene.stock?.previewUrl) return scene.stock.previewUrl
  }
  return undefined
}

function AiStoryboard({
  videoId,
  draft,
  kenBurns,
  videoModel,
}: {
  videoId: string
  draft: VideoDraft
  kenBurns: boolean
  videoModel: string
}) {
  const wanted = draft.scenes.filter((scene) => sceneWantsMotion(scene, videoModel))
  const missing = wanted.filter((scene) => !scene.clipPath && !scene.clipUploadId).length

  return (
    <section className="mt-8 border border-line bg-surface p-6">
      <p className="font-mono text-xs tracking-[0.16em] text-accent uppercase">Stills</p>
      <h2 className="mt-2 text-xl font-semibold">Storyboard</h2>
      {missing > 0 && !kenBurns ? (
        <ClipRetryForm
          videoId={videoId}
          missing={missing}
          wanted={wanted.length}
          videoModel={videoModel}
          presenter={draft.motionIntent === 'presenter'}
        />
      ) : (
        <p className="mt-2 text-sm text-muted">
          {kenBurns
            ? 'Este proyecto es solo paneo: las stills no se animan con IA.'
            : 'Las stills aprobadas. Animada = hubo clip IA; paneo = Ken Burns o clip fallido.'}
        </p>
      )}
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {draft.scenes.map((scene, index) => {
          const live = Boolean(scene.clipPath || scene.clipUploadId)
          const paneo = !sceneWantsMotion(scene, videoModel)
          return (
            <figure key={index} className="border border-line bg-bg">
              {scene.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={scene.imageUrl}
                  alt={scene.onScreenTitle || `Escena ${index + 1}`}
                  className="aspect-video w-full object-cover"
                />
              ) : (
                <div className="flex aspect-video items-center justify-center font-mono text-xs text-muted">
                  sin still
                </div>
              )}
              <figcaption className="px-2 py-2 font-mono text-[11px] text-muted">
                {index + 1}. {scene.onScreenTitle || 'escena'}
                {' · '}
                {live ? 'animada' : paneo ? 'paneo' : 'sin clip IA'}
              </figcaption>
            </figure>
          )
        })}
      </div>
    </section>
  )
}
