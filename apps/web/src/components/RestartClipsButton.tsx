'use client'

export function RestartClipsButton({
  videoId,
  compact = false,
}: {
  videoId: string
  compact?: boolean
}) {
  return (
    <form
      action={`/api/videos/${videoId}/restart-clips`}
      method="post"
      onSubmit={(event) => {
        if (
          !window.confirm(
            '¿Volver a pedir los clips a Seedance?\n\nSe conservan el guión, las stills y los prompts de acción. Solo se regenera esta etapa.',
          )
        ) {
          event.preventDefault()
        }
      }}
    >
      <button
        type="submit"
        className={
          compact
            ? 'border border-line px-3 py-1.5 font-mono text-[11px] text-muted hover:border-muted hover:text-ink'
            : 'border border-line px-5 py-3 text-sm hover:border-muted'
        }
      >
        Volver a animar stills
      </button>
    </form>
  )
}
