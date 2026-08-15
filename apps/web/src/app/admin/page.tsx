import {
  countVideosInWindowByAccount,
  effectiveAccountLimit,
  getInstanceSettings,
} from '@agc/shared'
import { authService } from '@/server/pb'
import { requireAdmin } from '@/server/auth'
import { AdminInviteForm } from '@/components/AdminInviteForm'

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>
}) {
  await requireAdmin()
  const { q } = await searchParams
  const query = (q || '').trim().toLowerCase()
  const pb = await authService()

  const settings = await getInstanceSettings(pb)
  const { counts, instanceUsed } = await countVideosInWindowByAccount(pb, settings.quota_window_days)
  const accounts = await pb.collection('accounts').getList(1, 200, { sort: '-created' })
  const users = await pb.collection('users').getList(1, 200, { sort: '-created' })
  const emailById = new Map(users.items.map((u) => [u.id, String(u.email || u.id)]))
  const nameById = new Map(users.items.map((u) => [u.id, String(u.name || '')]))

  const filteredAccounts = accounts.items.filter((a) => {
    if (!query) return true
    const ownerEmail = emailById.get(String(a.owner)) || ''
    const hay = `${a.name || ''} ${ownerEmail}`.toLowerCase()
    return hay.includes(query)
  })

  const keys = await pb.collection('api_keys').getFullList({
    filter: 'revoked_at = null',
    fields: 'id,user,prefix',
  })
  const keyByUser = new Map<string, string>()
  for (const key of keys) {
    const uid = String(key.user)
    if (!keyByUser.has(uid)) keyByUser.set(uid, String(key.prefix || ''))
  }

  const filteredUsers = users.items.filter((u) => {
    if (!query) return true
    const hay = `${u.email || ''} ${u.name || ''}`.toLowerCase()
    return hay.includes(query)
  })

  const jobs = await pb.collection('jobs').getList(1, 25, { sort: '-created' })
  const audit = await pb.collection('audit_log').getList(1, 25, { sort: '-created' })
  const recentVideos = await pb.collection('videos').getList(1, 20, { sort: '-created' })

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <p className="font-mono text-xs tracking-[0.18em] text-accent uppercase">Administración</p>
      <h1 className="mt-2 text-3xl font-semibold">Superadmin</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Cupos de la instancia, cuentas y actividad. Ventana actual:{' '}
        <span className="text-ink">{settings.quota_window_days} días</span> · videos en ventana:{' '}
        <span className="text-ink">
          {instanceUsed}/{settings.max_videos_instance}
        </span>
        .
      </p>

      <form
        action="/api/admin/settings"
        method="post"
        className="mt-8 grid gap-4 border border-line bg-surface p-6 sm:grid-cols-3"
      >
        <label className="grid gap-1 text-sm">
          Videos por cuenta (default)
          <input
            name="max_videos_per_user"
            type="number"
            min={0}
            defaultValue={settings.max_videos_per_user}
            className="border border-line bg-bg px-3 py-2"
          />
        </label>
        <label className="grid gap-1 text-sm">
          Videos por instalación
          <input
            name="max_videos_instance"
            type="number"
            min={0}
            defaultValue={settings.max_videos_instance}
            className="border border-line bg-bg px-3 py-2"
          />
        </label>
        <label className="grid gap-1 text-sm">
          Ventana (días)
          <input
            name="quota_window_days"
            type="number"
            min={1}
            defaultValue={settings.quota_window_days}
            className="border border-line bg-bg px-3 py-2"
          />
        </label>
        <div className="sm:col-span-3">
          <button type="submit" className="bg-primary px-4 py-2 text-sm font-semibold text-white">
            Guardar cuotas globales
          </button>
        </div>
      </form>

      <div className="mt-14 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">Cuentas</h2>
          <p className="mt-1 text-sm text-muted">
            {filteredAccounts.length} de {accounts.totalItems}. Override 0 = usa el default de
            instancia.
          </p>
        </div>
        <form method="get" className="flex gap-2">
          <input
            name="q"
            defaultValue={q || ''}
            placeholder="Buscar cuenta o dueño"
            className="border border-line bg-bg px-3 py-2 text-sm"
          />
          <button type="submit" className="border border-line px-3 py-2 text-sm text-muted hover:text-ink">
            Filtrar
          </button>
        </form>
      </div>

      <div className="mt-4 overflow-x-auto border border-line">
        <table className="w-full text-left text-sm">
          <thead className="bg-surface font-mono text-xs text-muted">
            <tr>
              <th className="px-3 py-2">Cuenta</th>
              <th className="px-3 py-2">Dueño</th>
              <th className="px-3 py-2">Uso / cupo</th>
              <th className="px-3 py-2">Override</th>
            </tr>
          </thead>
          <tbody>
            {filteredAccounts.map((a) => {
              const used = counts.get(a.id) || 0
              const limit = effectiveAccountLimit(settings, Number(a.quota_override) || 0)
              const ownerId = String(a.owner)
              return (
                <tr key={a.id} className="border-t border-line align-top">
                  <td className="px-3 py-3">
                    <p className="font-medium">{a.name || '—'}</p>
                    <p className="font-mono text-xs text-muted">{a.id}</p>
                  </td>
                  <td className="px-3 py-3">
                    <a href={`/admin/users/${ownerId}`} className="text-accent">
                      {emailById.get(ownerId) || ownerId}
                    </a>
                    <p className="font-mono text-xs text-muted">{nameById.get(ownerId) || '—'}</p>
                  </td>
                  <td className="px-3 py-3 font-mono text-xs">
                    <span className={used >= limit ? 'text-primary' : 'text-ink'}>
                      {used}/{limit}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <form action="/api/admin/accounts" method="post" className="flex gap-2">
                      <input type="hidden" name="account_id" value={a.id} />
                      <input type="hidden" name="return_to" value="/admin" />
                      <input
                        name="quota_override"
                        type="number"
                        min={0}
                        defaultValue={Number(a.quota_override) || 0}
                        className="w-20 border border-line bg-bg px-2 py-1"
                      />
                      <button type="submit" className="text-accent">
                        OK
                      </button>
                    </form>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-14">
        <h2 className="text-xl font-semibold">Usuarios</h2>
        <p className="mt-1 text-sm text-muted">
          {filteredUsers.length} de {users.totalItems}. Solo quienes tienen{' '}
          <span className="text-ink">Admin = sí</span> ven este panel; el resto solo entra a{' '}
          <a href="/app" className="text-accent">
            /app
          </a>{' '}
          (su cuenta, su API key y los videos del equipo).
        </p>
      </div>

      <AdminInviteForm
        accounts={accounts.items.map((a) => ({
          id: a.id,
          name: String(a.name || a.id),
        }))}
      />

      <div className="mt-4 overflow-x-auto border border-line">
        <table className="w-full text-left text-sm">
          <thead className="bg-surface font-mono text-xs text-muted">
            <tr>
              <th className="px-3 py-2">Usuario</th>
              <th className="px-3 py-2">Admin</th>
              <th className="px-3 py-2">Key</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {filteredUsers.map((u) => {
              const prefix = keyByUser.get(u.id) || '—'
              return (
                <tr key={u.id} className="border-t border-line align-top">
                  <td className="px-3 py-3">
                    <p className="font-medium">{u.email}</p>
                    <p className="font-mono text-xs text-muted">
                      {u.name || '—'} · {fmtDate(String(u.created))}
                    </p>
                  </td>
                  <td className="px-3 py-3">{u.is_admin ? 'sí' : 'no'}</td>
                  <td className="px-3 py-3 font-mono text-xs text-muted">{prefix}…</td>
                  <td className="px-3 py-3 text-right">
                    <a href={`/admin/users/${u.id}`} className="font-mono text-xs text-accent">
                      Ver
                    </a>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-14 grid gap-10 lg:grid-cols-2">
        <section>
          <h2 className="text-xl font-semibold">Actividad reciente</h2>
          <ul className="mt-4 divide-y divide-line border border-line text-sm">
            {recentVideos.items.map((v) => (
              <li key={v.id} className="px-4 py-3">
                <p className="font-medium">
                  {v.source_title || String(v.prompt || '').slice(0, 72) || v.slug}
                </p>
                <p className="mt-1 font-mono text-xs text-muted">
                  {v.kind || 'stock_video'} · {v.status} · {emailById.get(String(v.user)) || v.user} · cuenta{' '}
                  {String(v.account || '—')} · {fmtDate(String(v.created))}
                </p>
              </li>
            ))}
            {recentVideos.items.length === 0 ? (
              <li className="px-4 py-3 text-muted">Sin videos todavía.</li>
            ) : null}
          </ul>
        </section>

        <section>
          <h2 className="text-xl font-semibold">Jobs y auditoría</h2>
          <ul className="mt-4 divide-y divide-line border border-line font-mono text-xs">
            {jobs.items.slice(0, 12).map((j) => (
              <li key={`job-${j.id}`} className="px-4 py-2">
                <span className="text-ink">
                  job {j.status} · {j.type}
                </span>
                <span className="text-muted">
                  {' '}
                  · {emailById.get(String(j.user)) || j.user} · {fmtDate(String(j.created))}
                </span>
                {j.error ? <p className="mt-1 text-primary">{String(j.error).slice(0, 100)}</p> : null}
              </li>
            ))}
            {audit.items.slice(0, 12).map((a) => (
              <li key={`audit-${a.id}`} className="px-4 py-2 text-muted">
                audit · {a.action}
                {a.target_type ? ` · ${a.target_type}` : ''}
                {a.target_id ? ` · ${a.target_id}` : ''} · {fmtDate(String(a.created))}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  )
}

function fmtDate(iso: string) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toISOString().replace('T', ' ').slice(0, 16)
}
