import {
  COPY_VOICE_PRESETS,
  DEFAULT_IMAGE_MODEL_KEY,
  DEFAULT_MUSIC_KEY,
  DEFAULT_VIDEO_MODEL_KEY,
  DEFAULT_VOICE_KEY,
  DEFAULT_STYLE_KEY,
  IMAGE_MODEL_CATALOG,
  MUSIC_CATALOG,
  SOCIAL_LAYOUT_CATALOG,
  SOCIAL_SIZES,
  STYLE_CATALOG,
  VIDEO_MODEL_CATALOG,
  VOICE_CATALOG,
  listAccountAvatars,
  listAccountMembers,
  listBrandLogos,
  listCustomLooks,
  listPendingInvites,
  parseBumperLook,
  type ProjectKind,
} from '@agc/shared'
import { authService } from '@/server/pb'
import { consumeFlashKey, requireAccount } from '@/server/auth'
import { KeyPanel } from '@/components/KeyPanel'
import { BrandingPanel } from '@/components/BrandingPanel'
import { CreateProjectHub, type HubCatalog } from '@/components/CreateProjectHub'
import { TeamPanel } from '@/components/TeamPanel'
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

export default async function AppPage({
  searchParams,
}: {
  searchParams: Promise<{ created?: string; error?: string; invited?: string; deleted?: string }>
}) {
  const { user, account } = await requireAccount()
  const pb = await authService()
  const flashKey = await consumeFlashKey()
  const params = await searchParams
  const profile = await pb.collection('users').getOne(user.id)
  const keys = await pb.collection('api_keys').getList(1, 5, {
    filter: `user = "${user.id}" && revoked_at = null`,
    sort: '-id',
  })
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
  const active = keys.items[0]
  let logos: Awaited<ReturnType<typeof listBrandLogos>> = []
  try {
    logos = await listBrandLogos(pb, account.accountId)
  } catch {
    logos = []
  }

  const catalog: HubCatalog = {
    logos: logos.map((logo) => ({ id: logo.id, key: logo.key, label: logo.label })),
    voices: VOICE_CATALOG.map((voice) => ({
      key: voice.key,
      label: voice.label,
      note: voice.note,
    })),
    defaultVoice: DEFAULT_VOICE_KEY,
    music: MUSIC_CATALOG.map((track) => ({
      key: track.key,
      label: track.label,
      note: track.note,
    })),
    defaultMusic: DEFAULT_MUSIC_KEY,
    imageModels: IMAGE_MODEL_CATALOG.map((model) => ({
      key: model.key,
      label: model.label,
      note: model.note,
    })),
    defaultImageModel: DEFAULT_IMAGE_MODEL_KEY,
    videoModels: VIDEO_MODEL_CATALOG.map((model) => ({
      key: model.key,
      label: model.label,
      note: model.note,
    })),
    defaultVideoModel: DEFAULT_VIDEO_MODEL_KEY,
    visualStyles: STYLE_CATALOG.map((style) => ({
      key: style.key,
      label: style.label,
      note: style.note,
    })),
    defaultVisualStyle: DEFAULT_STYLE_KEY,
    defaultContactUrl: String(profile.contact_url || ''),
    defaultContactPhone: String(profile.contact_phone || ''),
    formats: Object.entries(SOCIAL_SIZES).map(([key, size]) => ({
      key,
      label: `${size.label} · ${size.width}×${size.height}`,
    })),
    socialLayouts: SOCIAL_LAYOUT_CATALOG.map((row) => ({
      key: row.key,
      label: row.label,
      note: row.note,
    })),
    copyVoices: COPY_VOICE_PRESETS.map((preset) => ({
      key: preset.key,
      label: preset.label,
      note: preset.note,
    })),
    avatars: await loadAvatars(pb, account.accountId),
    customLooks: await loadCustomLooks(pb, account.accountId),
    brandName: String(profile.brand_name || 'agc'),
    defaultBumperLook: parseBumperLook(profile.bumper_look),
  }

  const isOwner = account.role === 'owner' && account.status === 'active'
  const canProduce = account.status === 'active'
  let members: Awaited<ReturnType<typeof listAccountMembers>> = []
  let invites: Awaited<ReturnType<typeof listPendingInvites>> = []
  if (isOwner) {
    try {
      members = await listAccountMembers(pb, account.accountId)
      invites = await listPendingInvites(pb, account.accountId)
    } catch {
      members = []
      invites = []
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <p className="font-mono text-xs tracking-[0.18em] text-accent uppercase">Panel</p>
      <h1 className="mt-2 text-3xl font-semibold">Hola, {user.name || user.email}</h1>
      <p className="mt-2 text-muted">
        Cuenta <span className="text-ink">{account.accountName || 'sin nombre'}</span>
        {account.role === 'owner' ? ' · dueño' : ' · miembro'}
        {account.status === 'paused' ? ' · pausado' : ''}. Configurá tu marca, generá videos acá o
        pedíselos al agente con la misma API key.
      </p>

      {account.status === 'paused' ? (
        <p className="mt-6 border border-primary/40 bg-surface px-4 py-3 text-sm text-primary">
          Tu acceso está pausado. Podés ver el panel, pero no crear videos ni usar la API hasta que
          el dueño te reactive.
        </p>
      ) : null}

      {params.created ? (
        <p className="mt-6 border border-line bg-surface px-4 py-3 text-sm">
          Video en cola. En unos minutos aparece abajo como listo.
        </p>
      ) : null}
      {params.invited ? (
        <p className="mt-6 border border-line bg-surface px-4 py-3 text-sm">
          Listo: ya formás parte del equipo.
        </p>
      ) : null}
      {params.deleted ? (
        <p className="mt-6 border border-line bg-surface px-4 py-3 text-sm">
          Proyecto borrado. El job en curso se cortó.
        </p>
      ) : null}
      {params.error ? (
        <p className="mt-6 border border-primary/40 bg-surface px-4 py-3 text-sm text-primary">
          {params.error}
        </p>
      ) : null}

      <KeyPanel prefix={active?.prefix ?? '—'} flashKey={flashKey} />

      {isOwner ? <TeamPanel members={members} invites={invites} /> : null}

      {canProduce ? (
        <BrandingPanel
          brandName={String(profile.brand_name || '')}
          contactUrl={String(profile.contact_url || '')}
          contactPhone={String(profile.contact_phone || '')}
          logos={logos}
          bumperLook={parseBumperLook(profile.bumper_look)}
        />
      ) : null}
      {canProduce ? <CreateProjectHub catalog={catalog} /> : null}

      <section className="mt-14">
        <h2 className="text-xl font-semibold">Proyectos del equipo</h2>
        <p className="mt-2 text-sm text-muted">
          Todos los miembros activos de la cuenta ven los mismos proyectos.
        </p>
        {videos.items.length === 0 ? (
          <p className="mt-4 text-muted">Todavía no hay renders.</p>
        ) : (
          <ul className="mt-6 divide-y divide-line border border-line">
            {videos.items.map((v) => {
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
        )}
      </section>
    </main>
  )
}

async function loadCustomLooks(pb: Awaited<ReturnType<typeof authService>>, accountId: string) {
  try {
    const rows = await listCustomLooks(pb, accountId)
    return rows.map((row) => ({ id: row.id, name: row.name }))
  } catch {
    // La colección no existe hasta que corra la migración 017.
    return []
  }
}

async function loadAvatars(pb: Awaited<ReturnType<typeof authService>>, accountId: string) {
  try {
    const rows = await listAccountAvatars(pb, accountId)
    return rows.map((row) => ({ id: row.id, name: row.name, person: row.person }))
  } catch {
    return []
  }
}
