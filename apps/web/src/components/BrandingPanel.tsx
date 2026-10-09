'use client'

import { useState } from 'react'
import { BumperLookEditor } from '@/components/BumperLookEditor'
import { parseBumperLook, type BumperLook } from '@agc/shared/client'

export type LogoItem = { id: string; key: string; label: string }

export function BrandingPanel({
  brandName,
  contactUrl,
  contactPhone,
  logos,
  bumperLook,
}: {
  brandName: string
  contactUrl?: string
  contactPhone?: string
  logos: LogoItem[]
  bumperLook?: BumperLook | null
}) {
  const look = parseBumperLook(bumperLook)
  const [previewId, setPreviewId] = useState(logos[0]?.id || '')
  const previewLogo = logos.find((logo) => logo.id === previewId) || logos[0]
  return (
    <section className="mt-10 border border-line bg-surface p-6">
      <h2 className="text-xl font-semibold">Marca</h2>
      <p className="mt-2 max-w-2xl text-sm text-muted">
        Nombre, contacto, logos y cortinillas. Cada proyecto puede overridear URL, teléfono y el
        look de las placas. En MCP: <code>logo: &quot;a&quot;</code>. El catálogo es el mismo para
        todo el equipo ({logos.length} {logos.length === 1 ? 'logo' : 'logos'}).
      </p>

      <form action="/api/branding" method="post" className="mt-6 space-y-6">
        <div className="grid max-w-2xl gap-4 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="font-mono text-xs text-muted">Nombre en pantalla</span>
            <input
              name="brand_name"
              defaultValue={brandName}
              maxLength={80}
              placeholder="Tu marca"
              className="mt-2 w-full border border-line bg-bg px-3 py-2"
            />
          </label>
          <label className="block">
            <span className="font-mono text-xs text-muted">Sitio (url)</span>
            <input
              name="contact_url"
              defaultValue={contactUrl}
              autoComplete="off"
              maxLength={200}
              placeholder="https://tu-sitio.com"
              className="mt-2 w-full border border-line bg-bg px-3 py-2"
            />
          </label>
          <label className="block">
            <span className="font-mono text-xs text-muted">Teléfono</span>
            <input
              name="contact_phone"
              defaultValue={contactPhone}
              autoComplete="off"
              maxLength={40}
              placeholder="+52 55 0000 0000"
              className="mt-2 w-full border border-line bg-bg px-3 py-2"
            />
          </label>
        </div>

        <div>
          <p className="font-mono text-xs tracking-[0.16em] text-accent uppercase">Cortinillas</p>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Color de fondo, tamaño del logo y de la URL. Cada proyecto nuevo arranca con este
            look; lo podés cambiar al crear el video.
          </p>
          <div className="mt-4">
            <BumperLookEditor
              orientation="vertical"
              defaultLook={look}
              logoUrl={previewLogo ? `/api/branding/logos/${previewLogo.id}/file` : undefined}
              brandName={brandName || 'agc'}
              contactUrl={contactUrl}
              contactPhone={contactPhone}
              previewKind="out"
              embedded
            />
          </div>
        </div>

        <button type="submit" className="border border-line px-4 py-2 text-sm hover:border-muted">
          Guardar marca
        </button>
      </form>

      {logos.length === 0 ? (
        <p className="mt-8 text-sm text-muted">Todavía no hay logos. Subí uno con una clave corta (a, b, c…).</p>
      ) : null}

      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {logos.map((logo) => (
          <li key={logo.id} className="border border-line bg-bg p-4">
            <button
              type="button"
              onClick={() => setPreviewId(logo.id)}
              className={`mb-3 w-full border px-2 py-1 font-mono text-[10px] ${
                previewLogo?.id === logo.id
                  ? 'border-primary text-primary'
                  : 'border-line text-muted hover:border-muted'
              }`}
            >
              {previewLogo?.id === logo.id ? 'En la cortinilla' : 'Ver en la cortinilla'}
            </button>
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
          <span className="font-mono text-xs text-muted">PNG transparente (varios a la vez)</span>
          <input
            name="file"
            type="file"
            required
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            multiple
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
