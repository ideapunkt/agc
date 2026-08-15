import { notFound } from 'next/navigation'
import { getAccountQuotaSnapshot, listAccountMembers } from '@agc/shared'
import { authService } from '@/server/pb'
import { requireAdmin } from '@/server/auth'

export default async function AdminUserPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ error?: string }>
}) {
  const admin = await requireAdmin()
  const { id } = await params
  const { error } = await searchParams
  const pb = await authService()

  let user
  try {
    user = await pb.collection('users').getOne(id)
  } catch {
    notFound()
  }

  const ownedAccounts = await pb.collection('accounts').getList(1, 5, {
    filter: `owner = "${id}"`,
  })
  const account = ownedAccounts.items[0]
  const memberships = await pb.collection('account_members').getList(1, 20, {
    filter: `user = "${id}" && status != "removed"`,
  })

  let quota = null
  let team: Awaited<ReturnType<typeof listAccountMembers>> = []
  if (account) {
    quota = await getAccountQuotaSnapshot(pb, account.id)
    try {
      team = await listAccountMembers(pb, account.id)
    } catch {
      team = []
    }
  }

  const accountFilter = account ? `account = "${account.id}"` : `user = "${id}"`
  const videos = await pb.collection('videos').getList(1, 40, {
    filter: accountFilter,
    sort: '-created',
  })
  const jobs = await pb.collection('jobs').getList(1, 30, {
    filter: account ? `account = "${account.id}"` : `user = "${id}"`,
    sort: '-created',
  })
  const audit = await pb.collection('audit_log').getList(1, 40, {
    filter: `user = "${id}" || target_id = "${id}"`,
    sort: '-created',
  })
  const ledger = await pb.collection('usage_ledger').getList(1, 50, {
    filter: account ? `account = "${account.id}"` : `user = "${id}"`,
    sort: '-created',
  })
  const keys = await pb.collection('api_keys').getList(1, 10, {
    filter: `user = "${id}"`,
    sort: '-id',
  })

  const ledgerByKind = new Map<string, number>()
  for (const row of ledger.items) {
    const kind = String(row.kind || 'other')
    ledgerByKind.set(kind, (ledgerByKind.get(kind) || 0) + Number(row.units || 0))
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <a href="/admin" className="font-mono text-xs text-accent">
        ← Superadmin
      </a>
      <p className="mt-6 font-mono text-xs tracking-[0.18em] text-accent uppercase">Usuario</p>
      <h1 className="mt-2 text-3xl font-semibold">{user.email}</h1>
      <p className="mt-2 text-muted">
        {user.name || 'Sin nombre'} · creado {fmtDate(String(user.created))}
        {user.is_admin ? ' · admin' : ''}
      </p>

      {error ? (
        <p className="mt-6 border border-primary/40 bg-surface px-4 py-3 text-sm text-primary">{error}</p>
      ) : null}

      {account && quota ? (
        <section className="mt-8 grid gap-4 border border-line bg-surface p-6 sm:grid-cols-3">
          <div>
            <p className="font-mono text-xs text-muted">Cuenta</p>
            <p className="mt-2 text-lg font-semibold">{account.name}</p>
            <p className="mt-1 font-mono text-xs text-muted">{account.id}</p>
          </div>
          <div>
            <p className="font-mono text-xs text-muted">Uso en ventana</p>
            <p className="mt-2 text-2xl font-semibold">
              {quota.used}/{quota.limit}
            </p>
            <p className="mt-1 text-xs text-muted">{quota.windowDays} días</p>
          </div>
          <div>
            <p className="font-mono text-xs text-muted">Override de cupo (cuenta)</p>
            <form action="/api/admin/accounts" method="post" className="mt-2 flex gap-2">
              <input type="hidden" name="account_id" value={account.id} />
              <input type="hidden" name="return_to" value={`/admin/users/${user.id}`} />
              <input
                name="quota_override"
                type="number"
                min={0}
                defaultValue={quota.override}
                className="w-28 border border-line bg-bg px-3 py-2"
              />
              <button type="submit" className="bg-primary px-3 py-2 text-sm font-semibold text-white">
                Guardar
              </button>
            </form>
            <p className="mt-2 text-xs text-muted">0 = usa el default ({quota.defaultLimit}).</p>
          </div>
        </section>
      ) : (
        <p className="mt-8 text-sm text-muted">Este usuario no es dueño de una cuenta.</p>
      )}

      <section className="mt-6 flex flex-wrap gap-3">
        {user.id !== admin.id ? (
          <form action="/api/admin/users" method="post">
            <input type="hidden" name="user_id" value={user.id} />
            <input type="hidden" name="action" value="toggle_admin" />
            <input type="hidden" name="return_to" value={`/admin/users/${user.id}`} />
            <button type="submit" className="border border-line px-4 py-2 text-sm hover:border-muted">
              {user.is_admin ? 'Quitar admin' : 'Hacer admin'}
            </button>
          </form>
        ) : (
          <p className="text-sm text-muted">Sos vos: no podés quitarte el admin acá.</p>
        )}
      </section>

      <section className="mt-12">
        <h2 className="text-xl font-semibold">Memberships</h2>
        <ul className="mt-4 divide-y divide-line border border-line font-mono text-sm">
          {memberships.items.map((m) => (
            <li key={m.id} className="px-4 py-2">
              cuenta {String(m.account)} · {m.role} · {m.status}
            </li>
          ))}
          {memberships.items.length === 0 ? <li className="px-4 py-3 text-muted">Sin memberships.</li> : null}
        </ul>
      </section>

      {team.length > 0 ? (
        <section className="mt-12">
          <h2 className="text-xl font-semibold">Equipo de su cuenta</h2>
          <ul className="mt-4 divide-y divide-line border border-line text-sm">
            {team.map((m) => (
              <li key={m.id} className="px-4 py-2">
                {m.email} · {m.role} · {m.status}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="mt-12">
        <h2 className="text-xl font-semibold">API keys</h2>
        <ul className="mt-4 divide-y divide-line border border-line font-mono text-sm">
          {keys.items.map((k) => (
            <li key={k.id} className="flex justify-between gap-3 px-4 py-2">
              <span>
                {k.prefix}… {k.revoked_at ? '(revocada)' : '(activa)'}
                {k.account ? ` · cuenta ${k.account}` : ''}
              </span>
              <span className="text-muted">
                {k.last_used_at ? `último uso ${fmtDate(String(k.last_used_at))}` : 'sin uso'}
              </span>
            </li>
          ))}
          {keys.items.length === 0 ? <li className="px-4 py-3 text-muted">Sin keys.</li> : null}
        </ul>
      </section>

      <section className="mt-12">
        <h2 className="text-xl font-semibold">Videos ({videos.totalItems})</h2>
        <ul className="mt-4 divide-y divide-line border border-line text-sm">
          {videos.items.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <div>
                <p className="font-medium">
                  {v.source_title || String(v.prompt || '').slice(0, 72) || v.slug}
                </p>
                <p className="font-mono text-xs text-muted">
                  {v.kind || 'stock_video'} · {v.status} · {v.orientation} · {v.slug} ·{' '}
                  {fmtDate(String(v.created))}
                </p>
              </div>
              {v.status === 'ready' ? (
                <a href={`/v/${v.slug}`} className="font-mono text-xs text-accent">
                  Ver
                </a>
              ) : null}
            </li>
          ))}
          {videos.items.length === 0 ? <li className="px-4 py-3 text-muted">Sin videos.</li> : null}
        </ul>
      </section>

      <div className="mt-12 grid gap-10 lg:grid-cols-2">
        <section>
          <h2 className="text-xl font-semibold">Jobs</h2>
          <ul className="mt-4 divide-y divide-line border border-line font-mono text-xs">
            {jobs.items.map((j) => (
              <li key={j.id} className="px-4 py-2">
                <p>
                  {j.status} · {j.type} · {fmtDate(String(j.created))}
                </p>
                {j.error ? <p className="mt-1 text-primary">{String(j.error).slice(0, 140)}</p> : null}
              </li>
            ))}
            {jobs.items.length === 0 ? <li className="px-4 py-3 text-muted">Sin jobs.</li> : null}
          </ul>
        </section>

        <section>
          <h2 className="text-xl font-semibold">Auditoría</h2>
          <ul className="mt-4 divide-y divide-line border border-line font-mono text-xs text-muted">
            {audit.items.map((a) => (
              <li key={a.id} className="px-4 py-2">
                {a.action}
                {a.target_type ? ` · ${a.target_type}` : ''}
                {a.target_id ? ` · ${a.target_id}` : ''} · {fmtDate(String(a.created))}
              </li>
            ))}
            {audit.items.length === 0 ? <li className="px-4 py-3">Sin eventos.</li> : null}
          </ul>
        </section>
      </div>

      <section className="mt-12">
        <h2 className="text-xl font-semibold">Consumo (ledger)</h2>
        <div className="mt-4 flex flex-wrap gap-3">
          {[...ledgerByKind.entries()].map(([kind, units]) => (
            <div key={kind} className="border border-line bg-surface px-4 py-3">
              <p className="font-mono text-xs text-muted">{kind}</p>
              <p className="mt-1 text-lg font-semibold">{units}</p>
            </div>
          ))}
          {ledgerByKind.size === 0 ? <p className="text-sm text-muted">Sin consumo registrado.</p> : null}
        </div>
        <ul className="mt-4 divide-y divide-line border border-line font-mono text-xs">
          {ledger.items.slice(0, 20).map((row) => (
            <li key={row.id} className="flex justify-between gap-3 px-4 py-2">
              <span>
                {row.kind} · {row.units}
              </span>
              <span className="text-muted">{fmtDate(String(row.created))}</span>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}

function fmtDate(iso: string) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toISOString().replace('T', ' ').slice(0, 16)
}
