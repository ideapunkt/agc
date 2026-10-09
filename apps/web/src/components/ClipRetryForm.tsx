'use client'

import { useState } from 'react'
import { fallbackVideoModel, VIDEO_MODEL_CATALOG } from '@agc/shared/client'

const LIVE_MODELS = VIDEO_MODEL_CATALOG.filter((model) => model.key !== 'ken_burns')

export function ClipRetryForm({
  videoId,
  missing,
  wanted,
  videoModel,
  presenter = false,
}: {
  videoId: string
  missing: number
  wanted: number
  videoModel: string
  presenter?: boolean
}) {
  const seedanceAlt = videoModel.startsWith('bytedance/') ? fallbackVideoModel(videoModel) : null
  const initial =
    seedanceAlt ||
    (LIVE_MODELS.some((model) => model.key === videoModel) ? videoModel : LIVE_MODELS[0]?.key) ||
    ''
  const [modelKey, setModelKey] = useState(initial)
  const chosen = LIVE_MODELS.find((model) => model.key === modelKey) || LIVE_MODELS[0]
  const seedance = Boolean(chosen?.key.startsWith('bytedance/'))

  if (presenter) {
    return (
      <div className="mt-2 space-y-3">
        <p className="text-sm text-primary">
          {missing} de {wanted} tomas no tienen clip. Las fotos del presentador se conservan. El
          reintento vuelve a generar la voz y el lip-sync, sin cambiar de modelo.
        </p>
        <form action={`/api/videos/${videoId}/reopen`} method="post">
          <input type="hidden" name="target" value="ai_clips" />
          <input type="hidden" name="clip_retry" value="1" />
          <button type="submit" className="bg-primary px-4 py-2 text-sm font-semibold text-white">
            Reintentar el avatar
          </button>
        </form>
      </div>
    )
  }

  return (
    <div className="mt-2 space-y-3">
      <p className="text-sm text-primary">
        {missing} de {wanted} tomas no tienen clip. Las fotos se conservan y solo se reintentan
        esas tomas
        {chosen ? ` con ${chosen.label}` : ''}.
        {seedance
          ? ' Seedance suele rechazar fotos con caras reales; Veo o Sora suelen aceptarlas.'
          : ' Este modelo es el que se guarda y se usa en el reintento.'}
      </p>
      <form action={`/api/videos/${videoId}/reopen`} method="post" className="max-w-md space-y-3">
        <input type="hidden" name="target" value="ai_clips" />
        <input type="hidden" name="clip_retry" value="1" />
        <label className="block">
          <span className="font-mono text-xs text-muted">Modelo para reintentar</span>
          <select
            name="video_model"
            value={modelKey}
            onChange={(event) => setModelKey(event.target.value)}
            className="mt-1 w-full border border-line bg-bg px-3 py-2 text-sm"
          >
            {LIVE_MODELS.map((model) => (
              <option key={model.key} value={model.key}>
                {model.label}
                {model.note ? ` · ${model.note}` : ''}
                {model.key.startsWith('google/veo') ? ' · suele aceptar caras' : ''}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="bg-primary px-4 py-2 text-sm font-semibold text-white">
          Reintentar las {missing} tomas{chosen ? ` con ${chosen.label}` : ''}
        </button>
      </form>
    </div>
  )
}
