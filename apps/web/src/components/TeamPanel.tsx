'use client'

import { useState } from 'react'
import type { AccountInviteRow, AccountMemberRow } from '@agc/shared'

export function TeamPanel({
  members,
  invites,
}: {
  members: AccountMemberRow[]
  invites: AccountInviteRow[]
}) {
  const [flashLink, setFlashLink] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function invite(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setCopied(false)
    const form = e.currentTarget
    const email = new FormData(form).get('email')
    try {
      const res = await fetch('/api/team/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      const data = (await res.json()) as { ok?: boolean; url?: string; error?: string }
      if (!res.ok || !data.url) throw new Error(data.error || 'No se pudo invitar')
      setFlashLink(data.url)
      form.reset()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al invitar')
    } finally {
      setBusy(false)
    }
  }

  async function copyLink() {
    if (!flashLink) return
    await navigator.clipboard.writeText(flashLink)
    setCopied(true)
  }

  return (
    <section className="mt-14">
      <h2 className="text-xl font-semibold">Equipo</h2>
      <p className="mt-2 max-w-2xl text-sm text-muted">
        Invitá con un link. Cada persona tiene su login y API key; cupo, videos y logos son de la
        cuenta.
      </p>

      <form onSubmit={invite} className="mt-6 flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">
          Email
          <input
            name="email"
            type="email"
            required
            placeholder="colega@empresa.com"
            className="border border-line bg-bg px-3 py-2"
          />
        </label>
        <button
          type="submit"
          disabled={busy}
          className="bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {busy ? 'Generando…' : 'Generar link'}
        </button>
      </form>

      {error ? (
        <p className="mt-3 border border-primary/40 bg-surface px-3 py-2 text-sm text-primary">{error}</p>
      ) : null}

      {flashLink ? (
        <div className="mt-4 border border-line bg-surface p-4">
          <p className="text-sm">Copiá y mandá este link (válido 14 días):</p>
          <code className="mt-2 block break-all font-mono text-sm text-accent">{flashLink}</code>
          <button type="button" onClick={copyLink} className="mt-3 bg-primary px-3 py-1.5 text-sm text-white">
            {copied ? 'Copiado' : 'Copiar link'}
          </button>
        </div>
      ) : null}

      <ul className="mt-8 divide-y divide-line border border-line text-sm">
        {members.map((m) => (
          <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div>
              <p className="font-medium">{m.email}</p>
              <p className="font-mono text-xs text-muted">
                {m.label || m.name || '—'} · {m.role} · {m.status}
              </p>
              {m.role !== 'owner' ? (
                <form action="/api/team/members" method="post" className="mt-2 flex flex-wrap gap-2">
                  <input type="hidden" name="member_id" value={m.id} />
                  <input
                    name="label"
                    defaultValue={m.label}
                    placeholder="Etiqueta"
                    className="border border-line bg-bg px-2 py-1 text-xs"
                  />
                  <button type="submit" name="action" value="edit" className="text-xs text-accent">
                    Guardar
                  </button>
                </form>
              ) : null}
            </div>
            {m.role !== 'owner' ? (
              <div className="flex flex-wrap gap-2">
                {m.status === 'active' ? (
                  <form action="/api/team/members" method="post">
                    <input type="hidden" name="member_id" value={m.id} />
                    <button type="submit" name="action" value="pause" className="border border-line px-3 py-1.5 text-xs">
                      Pausar
                    </button>
                  </form>
                ) : (
                  <form action="/api/team/members" method="post">
                    <input type="hidden" name="member_id" value={m.id} />
                    <button
                      type="submit"
                      name="action"
                      value="resume"
                      className="border border-line px-3 py-1.5 text-xs"
                    >
                      Reactivar
                    </button>
                  </form>
                )}
                <form action="/api/team/members" method="post">
                  <input type="hidden" name="member_id" value={m.id} />
                  <button
                    type="submit"
                    name="action"
                    value="remove"
                    className="border border-primary/40 px-3 py-1.5 text-xs text-primary"
                  >
                    Quitar
                  </button>
                </form>
              </div>
            ) : null}
          </li>
        ))}
        {members.length === 0 ? <li className="px-4 py-3 text-muted">Sin miembros.</li> : null}
      </ul>

      {invites.length > 0 ? (
        <div className="mt-8">
          <h3 className="font-mono text-xs tracking-[0.14em] text-muted uppercase">Invitaciones pendientes</h3>
          <ul className="mt-3 divide-y divide-line border border-line text-sm">
            {invites.map((inv) => (
              <li key={inv.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="font-medium">{inv.email}</p>
                  <p className="font-mono text-xs text-muted">vence {fmtDate(inv.expiresAt)}</p>
                </div>
                <form action="/api/team/invite" method="post">
                  <input type="hidden" name="invite_id" value={inv.id} />
                  <input type="hidden" name="action" value="revoke" />
                  <button type="submit" className="text-xs text-primary">
                    Revocar
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  )
}

function fmtDate(iso: string) {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toISOString().slice(0, 10)
}
