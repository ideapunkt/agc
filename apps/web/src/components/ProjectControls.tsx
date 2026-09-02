'use client'

import type { ReopenTarget } from '@agc/shared/client'

const FIRST_EDIT: Record<string, { target: ReopenTarget; label: string }> = {
  real_estate: { target: 'photo_order', label: 'Volver a las fotos' },
  ai_video: { target: 'script', label: 'Volver al guión' },
  stock_video: { target: 'script', label: 'Volver al guión' },
  social_post: { target: 'layout', label: 'Volver a las placas' },
}

export function ProjectControls({
  videoId,
  kind,
  status,
  hasDraft,
  compact = false,
}: {
  videoId: string
  kind: string
  status: string
  hasDraft: boolean
  compact?: boolean
}) {
  const processing = !['ready', 'failed', 'awaiting_review'].includes(status)
  const edit = FIRST_EDIT[kind] || FIRST_EDIT.stock_video!
  const canEdit = hasDraft
  const btn =
    compact
      ? 'border border-line px-3 py-1.5 font-mono text-[11px] hover:border-muted'
      : 'border border-line px-4 py-2 text-sm hover:border-muted'
  const danger = compact
    ? 'border border-primary/50 px-3 py-1.5 font-mono text-[11px] text-primary hover:border-primary'
    : 'border border-primary/50 px-4 py-2 text-sm text-primary hover:border-primary'

  if (compact) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        {processing ? (
          <StopForm videoId={videoId} className={btn} label="Detener" />
        ) : null}
        <DeleteForm videoId={videoId} className={danger} label="Borrar" />
      </div>
    )
  }

  return (
    <section className="mt-8 border border-line bg-surface p-6">
      <p className="font-mono text-xs tracking-[0.16em] text-accent uppercase">
        {processing ? 'Producción en curso' : 'Proyecto'}
      </p>
      <h2 className="mt-2 text-lg font-semibold">
        {processing ? 'Cortar o borrar' : 'Borrar o reabrir'}
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
        {processing
          ? 'Hay un solo worker. Si este proyecto sigue en cola, Detener solo lo saca de la fila: el slot lo suelta el proyecto que está corriendo. En la consola aparece un botón para cortar ese job si es tuyo.'
          : 'Borrar quita el proyecto, los jobs y las fotos subidas. Reabrir una etapa está más abajo.'}
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        {processing ? <StopForm videoId={videoId} className={btn} label="Detener producción" /> : null}
        {processing && canEdit ? (
          <form
            action={`/api/videos/${videoId}/reopen`}
            method="post"
            onSubmit={(event) => {
              if (
                !window.confirm(
                  '¿Cortar esta corrida y volver a editar?\n\nEl worker suelta el job. El material que ya se guardó se conserva.',
                )
              ) {
                event.preventDefault()
              }
            }}
          >
            <input type="hidden" name="target" value={edit.target} />
            <button type="submit" className={btn}>
              {edit.label}
            </button>
          </form>
        ) : null}
        <DeleteForm videoId={videoId} className={danger} label="Borrar proyecto" />
      </div>
    </section>
  )
}

function StopForm({
  videoId,
  className,
  label,
}: {
  videoId: string
  className: string
  label: string
}) {
  return (
    <form
      action={`/api/videos/${videoId}/stop`}
      method="post"
      onSubmit={(event) => {
        if (
          !window.confirm(
            '¿Detener esta producción?\n\nEl worker corta el job y deja de gastar APIs. El proyecto queda como fallido; podés reabrir o borrar.',
          )
        ) {
          event.preventDefault()
        }
      }}
    >
      <button type="submit" className={className}>
        {label}
      </button>
    </form>
  )
}

function DeleteForm({
  videoId,
  className,
  label,
}: {
  videoId: string
  className: string
  label: string
}) {
  return (
    <form
      action={`/api/videos/${videoId}/delete`}
      method="post"
      onSubmit={(event) => {
        if (
          !window.confirm(
            '¿Borrar este proyecto?\n\nSe corta el job si sigue corriendo y se eliminan fotos y renders. No se puede deshacer.',
          )
        ) {
          event.preventDefault()
        }
      }}
    >
      <button type="submit" className={className}>
        {label}
      </button>
    </form>
  )
}
