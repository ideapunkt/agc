export function AdminQuotaForm({
  accountId,
  limit,
  returnTo,
}: {
  accountId: string
  limit: number
  returnTo: string
}) {
  const down = Math.max(1, limit - 5)
  const up = limit + 5
  return (
    <div className="flex flex-wrap items-center gap-1">
      <form action="/api/admin/accounts" method="post">
        <input type="hidden" name="account_id" value={accountId} />
        <input type="hidden" name="return_to" value={returnTo} />
        <input type="hidden" name="quota_override" value={down} />
        <button
          type="submit"
          className="border border-line px-2 py-1 font-mono text-xs hover:border-muted"
          title={`Bajar cupo a ${down}`}
        >
          −5
        </button>
      </form>
      <form action="/api/admin/accounts" method="post" className="flex gap-1">
        <input type="hidden" name="account_id" value={accountId} />
        <input type="hidden" name="return_to" value={returnTo} />
        <input
          name="quota_override"
          type="number"
          min={0}
          defaultValue={limit}
          aria-label="Cupo de videos"
          className="w-16 border border-line bg-bg px-2 py-1 font-mono text-sm"
        />
        <button type="submit" className="bg-primary px-2 py-1 text-xs font-semibold text-white">
          Guardar
        </button>
      </form>
      <form action="/api/admin/accounts" method="post">
        <input type="hidden" name="account_id" value={accountId} />
        <input type="hidden" name="return_to" value={returnTo} />
        <input type="hidden" name="quota_override" value={up} />
        <button
          type="submit"
          className="border border-line px-2 py-1 font-mono text-xs hover:border-muted"
          title={`Subir cupo a ${up}`}
        >
          +5
        </button>
      </form>
    </div>
  )
}
