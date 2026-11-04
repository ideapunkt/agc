'use client'

import dynamic from 'next/dynamic'
import { useState } from 'react'
import {
  applyFieldText,
  BLEND_MODES,
  fieldText,
  SCENE_FIELDS,
  SCENE_TYPE_CATALOG,
  type SceneField,
  type SceneType,
} from '@agc/shared/client'

// Remotion solo se carga al abrir la vista previa: pesa y no hace falta en el servidor.
const ScenePreview = dynamic(() => import('./ScenePreview'), { ssr: false })

type Data = Record<string, unknown>

const BLEND_FIELD: SceneField = { path: 'blend', label: 'Mezcla', kind: 'select' }
const box = 'mt-2 w-full border border-line bg-surface px-3 py-2'

/**
 * Tipo, rótulo y datos de una escena gráfica con un campo por dato. Los tipos sin campos
 * (pantalla dividida, galería) conservan el editor JSON. Escribe `scene_<i>_type|label|data`.
 */
export function SceneDataEditor({
  index,
  type: initialType,
  label,
  data: initialData,
  look,
}: {
  index: number
  type: string
  label: string
  data: Data
  /** Clave del look del video, para la vista previa. */
  look?: string
}) {
  const [preview, setPreview] = useState(false)
  const [type, setType] = useState(initialType)
  const [data, setData] = useState<Data>(initialData)
  // Texto en edición por campo: así «Enter» al final de una lista no se pierde al reconvertir.
  const [raw, setRaw] = useState<Record<string, string>>({})
  const fields = SCENE_FIELDS[type as SceneType]

  function changeType(next: string) {
    setType(next)
    // Un tipo nuevo empieza limpio; solo se conserva la foto de fondo.
    setData(
      typeof data.bg === 'string'
        ? { bg: data.bg, ...(typeof data.blend === 'string' ? { blend: data.blend } : {}) }
        : {},
    )
    setRaw({})
  }

  function edit(field: SceneField, value: string) {
    setRaw((r) => ({ ...r, [field.path]: value }))
    setData((d) => applyFieldText(field, d, value))
  }

  return (
    <>
      <div className="mt-3 grid gap-3 sm:grid-cols-[12rem_1fr]">
        <label className="block">
          <span className="font-mono text-xs text-muted">Tipo de escena</span>
          <select
            name={`scene_${index}_type`}
            value={type}
            onChange={(e) => changeType(e.target.value)}
            className={box}
          >
            {SCENE_TYPE_CATALOG.filter((row) => row.implemented && row.media !== 'required').map((row) => (
              <option key={row.key} value={row.key}>
                {row.label}
              </option>
            ))}
            {['split', 'gallery'].includes(initialType) ? (
              <option value={initialType}>{SCENE_TYPE_CATALOG.find((row) => row.key === initialType)?.label}</option>
            ) : null}
          </select>
        </label>
        <label className="block">
          <span className="font-mono text-xs text-muted">Rótulo</span>
          <input name={`scene_${index}_label`} defaultValue={label} maxLength={40} className={box} />
        </label>
      </div>
      {fields ? (
        <>
          <input type="hidden" name={`scene_${index}_data`} value={JSON.stringify(data)} />
          <div className="mt-3 flex flex-wrap items-start gap-4">
            <button
              type="button"
              onClick={() => setPreview((v) => !v)}
              className="border border-line px-3 py-1.5 font-mono text-xs"
            >
              {preview ? 'Ocultar vista previa' : 'Ver escena'}
            </button>
            {preview ? (
              <ScenePreview look={look} type={type} label={label} data={data} />
            ) : null}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {fields.map((field) => {
              const value = raw[field.path] ?? fieldText(field, data)
              const wide = field.kind !== 'text' && field.kind !== 'number' && field.kind !== 'select'
              return (
                <label key={field.path} className={`block ${wide ? 'sm:col-span-2' : ''}`}>
                  <span className="font-mono text-xs text-muted">
                    {field.label}
                    {field.hint ? ` · ${field.hint}` : ''}
                  </span>
                  {field.kind === 'select' ? (
                    <select value={value} onChange={(e) => edit(field, e.target.value)} className={box}>
                      <option value="">—</option>
                      {field.options!.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </select>
                  ) : wide ? (
                    <textarea
                      value={value}
                      rows={field.kind === 'longtext' ? 3 : 4}
                      onChange={(e) => edit(field, e.target.value)}
                      className={box}
                    />
                  ) : (
                    <input
                      value={value}
                      inputMode={field.kind === 'number' ? 'decimal' : undefined}
                      onChange={(e) => edit(field, e.target.value)}
                      className={box}
                    />
                  )}
                </label>
              )
            })}
            {typeof data.bg === 'string' ? (
              <label className="block">
                <span className="font-mono text-xs text-muted">Mezcla de la foto de fondo</span>
                <select
                  value={typeof data.blend === 'string' ? data.blend : ''}
                  onChange={(e) => edit(BLEND_FIELD, e.target.value)}
                  className={box}
                >
                  <option value="">Foto tal cual</option>
                  {BLEND_MODES.map((mode) => (
                    <option key={mode} value={mode}>
                      {mode}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
          </div>
        </>
      ) : (
        <label className="mt-3 block">
          <span className="font-mono text-xs text-muted">Datos de la escena (JSON)</span>
          <textarea
            name={`scene_${index}_data`}
            rows={5}
            defaultValue={JSON.stringify(initialData, null, 2)}
            className={`${box} font-mono text-xs`}
          />
        </label>
      )}
    </>
  )
}
