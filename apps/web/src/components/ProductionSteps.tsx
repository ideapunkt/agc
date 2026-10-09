type Step = { id: string; label: string; statuses: string[]; gate?: string }

const STEPS_BY_KIND: Record<string, Step[]> = {
  stock_video: [
    { id: 'script', label: 'Resumen y guión', statuses: ['queued', 'script'], gate: 'script' },
    { id: 'assets', label: 'Clips stock', statuses: ['assets'], gate: 'assets' },
    { id: 'render', label: 'Voz y render', statuses: ['tts', 'render'] },
  ],
  ai_video: [
    { id: 'script', label: 'Plan de tomas', statuses: ['queued', 'script'], gate: 'script' },
    { id: 'images', label: 'Imágenes de escena', statuses: ['images'], gate: 'scene_images' },
    { id: 'motion', label: 'Movimiento', statuses: ['motion'], gate: 'motion' },
    { id: 'ai_clips', label: 'Animar stills', statuses: ['ai_clips'] },
    { id: 'clips', label: 'Locución', statuses: [], gate: 'clips' },
    { id: 'render', label: 'Voz y render', statuses: ['tts', 'render'] },
  ],
  real_estate: [
    { id: 'photos', label: 'Elenco de fotos', statuses: ['queued', 'photos'], gate: 'photo_order' },
    { id: 'copy', label: 'Guión', statuses: ['copy'], gate: 'copy' },
    { id: 'render', label: 'Voz y render', statuses: ['tts', 'render'] },
  ],
  social_post: [
    { id: 'layout', label: 'Texto y placas', statuses: ['queued', 'layout'], gate: 'layout' },
    { id: 'images', label: 'Imágenes', statuses: ['images'] },
    { id: 'render', label: 'Render de placas', statuses: ['render'] },
  ],
  presenter: [
    { id: 'script', label: 'Plan de tomas', statuses: ['queued', 'script'], gate: 'script' },
    { id: 'images', label: 'Presentador y stock', statuses: ['images'], gate: 'scene_images' },
    { id: 'render', label: 'Voz y avatar', statuses: ['tts', 'ai_clips', 'render'] },
  ],
}

export function ProductionSteps({
  current,
  mode,
  reviewGate,
  kind = 'stock_video',
  presenter = false,
}: {
  current: string
  mode?: string
  reviewGate?: string
  kind?: string
  presenter?: boolean
}) {
  const steps =
    (presenter ? STEPS_BY_KIND.presenter : STEPS_BY_KIND[kind]) || STEPS_BY_KIND.stock_video!
  const idx = stepIndex(steps, current, reviewGate)

  return (
    <ol className="mt-8 flex flex-wrap gap-2">
      {steps.map((step, i) => {
        const done = i < idx
        const active = i === idx
        const label =
          active && current === 'queued' && step.statuses.includes('queued')
            ? 'En cola'
            : step.label
        return (
          <li
            key={step.id}
            className={`border px-3 py-1.5 font-mono text-xs ${
              done
                ? 'border-accent/40 text-accent'
                : active
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-line text-muted'
            }`}
          >
            {i + 1}. {label}
            {active && mode === 'guided' && reviewGate && step.gate === reviewGate
              ? ' · revisar'
              : ''}
          </li>
        )
      })}
      <li
        className={`border px-3 py-1.5 font-mono text-xs ${
          current === 'ready' ? 'border-accent bg-accent/10 text-accent' : 'border-line text-muted'
        }`}
      >
        {steps.length + 1}. Listo
      </li>
    </ol>
  )
}

function stepIndex(steps: Step[], status: string, reviewGate?: string) {
  if (status === 'ready') return steps.length
  if (status === 'awaiting_review' && reviewGate) {
    const found = steps.findIndex((step) => step.gate === reviewGate)
    if (found >= 0) return found
  }
  const found = steps.findIndex((step) => step.statuses.includes(status))
  if (found >= 0) return found
  if (status === 'failed') return steps.length - 1
  return 0
}
