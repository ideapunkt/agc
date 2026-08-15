'use client'

export type LogoItem = { id: string; key: string; label: string }

export function BrandingPanel({
  brandName,
  logos,
}: {
  brandName: string
  logos: LogoItem[]
}) {
  return (
    <section className="mt-10 border border-line bg-surface p-6">
      <h2 className="text-xl font-semibold">Catálogo de logos</h2>
      <p className="mt-2 max-w-2xl text-sm text-muted">
        Guardá varios logos (A, B, C…). Cada video elige uno; si no elegís ninguno, sale sin logo.
        En MCP: <code>logo: &quot;a&quot;</code>. Los miembros del equipo ven el mismo catálogo (
        {logos.length} {logos.length === 1 ? 'logo' : 'logos'}).
      </p>

      <form action="/api/branding" method="post" className="mt-6">
        <label className="block max-w-md">
          <span className="font-mono text-xs text-muted">Nombre en pantalla (lower third)</span>
          <input
            name="brand_name"
            defaultValue={brandName}
            maxLength={80}
            placeholder="Tu marca"
            className="mt-2 w-full border border-line bg-bg px-3 py-2"
          />
        </label>
        <button type="submit" className="mt-3 border border-line px-4 py-2 text-sm hover:border-muted">
          Guardar nombre
        </button>
      </form>

      {logos.length === 0 ? (
        <p className="mt-8 text-sm text-muted">Todavía no hay logos. Subí uno con una clave corta (a, b, c…).</p>
      ) : null}

      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {logos.map((logo) => (
          <li key={logo.id} className="border border-line bg-bg p-4">
            <div className="flex h-24 items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/branding/logos/${logo.id}/file`}
                alt={logo.label}
                className="max-h-24 max-w-full object-contain"
              />
            </div>
            <p className="mt-3 font-mono text-xs text-accent">{logo.key}</p>
            <p className="text-sm">{logo.label}</p>
            <form action={`/api/branding/logos/${logo.id}/delete`} method="post" className="mt-3">
              <button type="submit" className="font-mono text-xs text-muted hover:text-primary">
                Quitar
              </button>
            </form>
          </li>
        ))}
      </ul>

      <form
        action="/api/branding/logos"
        method="post"
        encType="multipart/form-data"
        className="mt-8 grid gap-4 border border-line bg-bg p-4 sm:grid-cols-3"
      >
        <label className="block">
          <span className="font-mono text-xs text-muted">Clave (a, b, brujula)</span>
          <input
            name="key"
            required
            pattern="[a-z0-9_-]{1,24}"
            placeholder="a"
            className="mt-2 w-full border border-line bg-surface px-3 py-2 font-mono"
          />
        </label>
        <label className="block">
          <span className="font-mono text-xs text-muted">Nombre visible</span>
          <input name="label" placeholder="Logo principal" className="mt-2 w-full border border-line bg-surface px-3 py-2" />
        </label>
        <label className="block">
          <span className="font-mono text-xs text-muted">PNG transparente</span>
          <input
            name="file"
            type="file"
            required
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            className="mt-2 block w-full text-sm"
          />
        </label>
        <div className="sm:col-span-3">
          <button type="submit" className="bg-primary px-4 py-2 text-sm font-semibold text-white">
            Agregar logo
          </button>
        </div>
      </form>
    </section>
  )
}
