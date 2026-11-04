import { type ProjectKind } from '@agc/shared'
import { authService } from '@/server/pb'
import { requireAccount } from '@/server/auth'
import { ProjectControls } from '@/components/ProjectControls'

const KIND_LABEL: Record<ProjectKind, string> = {
  stock_video: 'stock',
  ai_video: 'ia',
  real_estate: 'real estate',
  social_post: 'post',
  recording: 'grabación',
}

const GATE_CTA: Record<string, string> = {
  script: 'Revisar guión',
  assets: 'Revisar clips',
  scene_images: 'Revisar imágenes',
  motion: 'Revisar movimiento',
  clips: 'Revisar locución',
  photo_order: 'Curar fotos',
  copy: 'Revisar guión',
  layout: 'Revisar placas',
  overlays: 'Revisar gráficos',
}

const GROUPS = [
  { key: 'review', title: 'Esperan tu revisión', hint: 'Estos proyectos están pausados hasta que los revises.' },
  { key: 'working', title: 'En producción', hint: 'Se están generando; puedes abrirlos para ver el avance.' },
  { key: 'ready', title: 'Listos', hint: '' },
  { key: 'failed', title: 'Con fallo', hint: 'Ábrelos para ver qué pasó y reintentar.' },
] as const

function groupOf(status: string): (typeof GROUPS)[number]['key'] {
  if (status === 'awaiting_review') return 'review'
  if (status === 'ready') return 'ready'
  if (status === 'failed') return 'failed'
  return 'working'
}

export default async function AppPage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string; error?: string; invited?: string; deleted?: string }>
}) {
  const { user, account } = await requireAccount()
  const pb = await authService()
  const params = await searchParams
  const videos = await pb.collection('videos').getList(1, 50, {
    filter: `account = "${account.accountId}"`,
    sort: '-created',
  })
  const creatorIds = [...new Set(videos.items.map((v) => String(v.user || '')).filter(Boolean))]
  const creatorEmail = new Map<string, string>()
  for (const uid of creatorIds) {
    try {
      const u = await pb.collection('users').getOne(uid)
      creatorEmail.set(uid, String(u.email || uid))
    } catch {
      creatorEmail.set(uid, uid)
    }
  }
  const canProduce = account.status === 'active'

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs tracking-[0.18em] text-accent uppercase">Proyectos</p>
          <h1 className="mt-2 text-3xl font-semibold">Hola, {user.name || user.email}</h1>
          <p className="mt-2 text-muted">
            Cuenta <span className="text-ink">{account.accountName || 'sin nombre'}</span>
            {account.role === 'owner' ? ' · dueño' : ' · miembro'}
            {account.status === 'paused' ? ' · pausado' : ''}. Todos los miembros activos ven los mismos proyectos.
          </p>
        </div>
        {canProduce ? (
          <a href="/app/nuevo" className="bg-primary px-5 py-3 text-sm font-semibold text-white hover:brightness-110">
            Nuevo video
          </a>
        ) : null}
      </div>

      {account.status === 'paused' ? (
        <p className="mt-6 border border-primary/40 bg-surface px-4 py-3 text-sm text-primary">
          Tu acceso está pausado. Puedes ver los proyectos, pero no crear videos ni usar la API hasta que el dueño te reactive.
        </p>
      ) : null}
      {params.created ? (
        <p className="mt-6 border border-line bg-surface px-4 py-3 text-sm">
          Video en cola. En unos minutos aparece abajo como listo.
        </p>
      ) : null}
      {params.invited ? (
        <p className="mt-6 border border-line bg-surface px-4 py-3 text-sm">Listo: ya formas parte del equipo.</p>
      ) : null}
      {params.deleted ? (
        <p className="mt-6 border border-line bg-surface px-4 py-3 text-sm">Proyecto borrado. El job en curso se cortó.</p>
      ) : null}
      {params.error ? (
        <p className="mt-6 border border-primary/40 bg-surface px-4 py-3 text-sm text-primary">{params.error}</p>
      ) : null}

      {videos.items.length === 0 ? (
        <section className="mt-10 border border-line px-6 py-10">
          <h2 className="text-xl font-semibold">Todavía no hay proyectos</h2>
          <p className="mt-2 max-w-xl text-sm text-muted">
            Crea el primero: eliges el tipo de video, escribes de qué trata y el resto se prepara solo.
          </p>
          {canProduce ? (
            <a href="/app/nuevo" className="mt-5 inline-block bg-primary px-5 py-3 text-sm font-semibold text-white">
              Crear el primer video
            </a>
          ) : null}
        </section>
      ) : (
        GROUPS.map((group) => {
          const rows = videos.items.filter((v) => groupOf(String(v.status)) === group.key)
          if (rows.length === 0) return null
          return (
            <section key={group.key} className="mt-10">
              <h2 className="text-xl font-semibold">
                {group.title} <span className="font-mono text-sm text-muted">{rows.length}</span>
              </h2>
              {group.hint ? <p className="mt-1 text-sm text-muted">{group.hint}</p> : null}
              <ul className="mt-4 divide-y divide-line border border-line">
                {rows.map((v) => {
              const kind = String(v.kind || 'stock_video') as ProjectKind
              const isPost = kind === 'social_post'
              return (
                <li
                  key={v.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-medium">
                      <span className="border border-line px-1.5 py-0.5 font-mono text-[10px] tracking-[0.14em] text-accent uppercase">
                        {KIND_LABEL[kind] || kind}
                      </span>
                      <span>{v.source_title || String(v.prompt || '').slice(0, 72) || v.slug}</span>
                    </p>
                    <p className="font-mono text-xs text-muted">
                      {v.status} · {isPost ? 'post' : v.orientation} · {v.slug}
                      {v.duration_sec ? ` · ${v.duration_sec}s` : ''}
                      {creatorEmail.get(String(v.user))
                        ? ` · ${creatorEmail.get(String(v.user))}`
                        : ''}
                      {v.status === 'tts' || v.status === 'render' ? ' · voz+render 5–12 min' : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                  {v.status === 'ready' ? (
                    <a href={`/app/videos/${v.id}`} className="font-mono text-sm text-accent">
                      {isPost ? 'Ver placas' : 'Abrir proyecto'}
                    </a>
                  ) : v.status === 'awaiting_review' ? (
                    <a href={`/app/videos/${v.id}`} className="font-mono text-sm text-accent">
                      {GATE_CTA[String(v.review_gate || '')] || 'Revisar'}
                    </a>
                  ) : v.status === 'failed' ? (
                    <a href={`/app/videos/${v.id}`} className="font-mono text-sm text-primary">
                      Ver fallo
                    </a>
                  ) : (
                    <a href={`/app/videos/${v.id}`} className="font-mono text-sm text-accent">
                      {v.status === 'render' || v.stage === 'render'
                        ? 'Abrir (render)'
                        : v.status === 'tts' || v.stage === 'tts'
                          ? 'Abrir (voz)'
                          : 'Abrir'}
                    </a>
                  )}
                  <ProjectControls
                    videoId={v.id}
                    kind={kind}
                    status={String(v.status)}
                    hasDraft={Boolean(v.draft)}
                    compact
                  />
                  </div>
                </li>
              )
                })}
              </ul>
            </section>
          )
        })
      )}
    </main>
  )
}
