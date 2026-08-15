'use client'

import { useState } from 'react'

type AccountOption = { id: string; name: string }

export function AdminInviteForm({ accounts }: { accounts: AccountOption[] }) {
  const [flashLink, setFlashLink] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setCopied(false)
    const form = e.currentTarget
    const data = new FormData(form)
    try {
      const res = await fetch('/api/admin/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: data.get('email'),
          account_id: data.get('account_id'),
        }),
      })
      const json = (await res.json()) as { ok?: boolean; url?: string; error?: string }
      if (!res.ok || !json.url) throw new Error(json.error || 'No se pudo invitar')
      setFlashLink(json.url)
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

  if (accounts.length === 0) {
    return <p className="mt-4 text-sm text-muted">No hay cuentas para invitar.</p>
  }

  return (
    <div className="mt-6 border border-line bg-surface p-6">
      <h3 className="text-lg font-semibold">Invitar usuario a una cuenta</h3>
      <p className="mt-2 max-w-2xl text-sm text-muted">
        Generá un link. La persona se registra o entra con ese email, acepta, y ve el panel de la
        cuenta (videos y logos compartidos) con su propia API key. No será superadmin.
      </p>

      <form onSubmit={onSubmit} className="mt-5 flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">
          Cuenta
          <select
            name="account_id"
            required
            defaultValue={accounts[0]?.id}
            className="border border-line bg-bg px-3 py-2"
          >
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name || a.id}
              </option>
            ))}
          </select>
        </label>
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
          {busy ? 'Generando…' : 'Generar link de invitación'}
        </button>
      </form>

      {error ? (
        <p className="mt-3 border border-primary/40 bg-bg px-3 py-2 text-sm text-primary">{error}</p>
      ) : null}

      {flashLink ? (
        <div className="mt-4 border border-line bg-bg p-4">
          <p className="text-sm">Copiá y mandá este link (válido 14 días):</p>
          <code className="mt-2 block break-all font-mono text-sm text-accent">{flashLink}</code>
          <button type="button" onClick={copyLink} className="mt-3 bg-primary px-3 py-1.5 text-sm text-white">
            {copied ? 'Copiado' : 'Copiar link'}
          </button>
        </div>
      ) : null}
    </div>
  )
}
