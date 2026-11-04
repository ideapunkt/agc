import type { SceneType } from './templates'

/**
 * Campos editables de cada tipo de escena gráfica. El editor de la revisión los dibuja como
 * formulario y los vuelve a convertir en `data`, en vez de pedir JSON a mano.
 * `lines`: una entrada por línea; `pairs`: «etiqueta: valor»; `steps`: «etiqueta | texto».
 */
export type SceneField = {
  /** Ruta dentro de `data` (admite un nivel de punto: `left.title`). */
  path: string
  label: string
  kind: 'text' | 'longtext' | 'number' | 'lines' | 'pairs' | 'steps' | 'select'
  options?: string[]
  hint?: string
}

/** Mezclas de la foto de fondo con el color del look (`data.blend`); vacío = foto tal cual. */
export const BLEND_MODES = ['multiply', 'screen', 'overlay', 'soft-light'] as const

const ICONS = ['bolt', 'star', 'heart', 'shield', 'flame', 'clock', 'chart', 'lock', 'check']

export const SCENE_FIELDS: Partial<Record<SceneType, SceneField[]>> = {
  title: [
    { path: 'title', label: 'Título', kind: 'text' },
    { path: 'subtitle', label: 'Subtítulo', kind: 'text' },
  ],
  stat: [
    { path: 'value', label: 'Cifra', kind: 'text' },
    { path: 'prefix', label: 'Prefijo', kind: 'text' },
    { path: 'suffix', label: 'Sufijo', kind: 'text', hint: 'Ej. %, € o m²' },
    { path: 'caption', label: 'Qué mide', kind: 'text' },
  ],
  list: [
    { path: 'heading', label: 'Encabezado', kind: 'text' },
    { path: 'items', label: 'Puntos', kind: 'lines', hint: 'Uno por línea' },
  ],
  quote: [
    { path: 'text', label: 'Frase', kind: 'longtext' },
    { path: 'author', label: 'Autor', kind: 'text' },
  ],
  compare: [
    { path: 'heading', label: 'Encabezado', kind: 'text' },
    { path: 'left.title', label: 'Izquierda · título', kind: 'text' },
    { path: 'left.points', label: 'Izquierda · puntos', kind: 'lines', hint: 'Uno por línea' },
    { path: 'right.title', label: 'Derecha · título', kind: 'text' },
    { path: 'right.points', label: 'Derecha · puntos', kind: 'lines', hint: 'Uno por línea' },
  ],
  chart: [
    { path: 'heading', label: 'Encabezado', kind: 'text' },
    { path: 'unit', label: 'Unidad', kind: 'text' },
    { path: 'items', label: 'Barras', kind: 'pairs', hint: 'Una por línea: Centro: 8' },
  ],
  timeline: [
    { path: 'heading', label: 'Encabezado', kind: 'text' },
    { path: 'steps', label: 'Etapas', kind: 'steps', hint: 'Una por línea: Visita | Con el agente' },
  ],
  kinetic: [
    { path: 'text', label: 'Frase', kind: 'longtext' },
    { path: 'emphasis', label: 'Palabras destacadas', kind: 'lines', hint: 'Una por línea, tal como salen en la frase' },
  ],
  terminal: [
    { path: 'title', label: 'Título de la ventana', kind: 'text' },
    { path: 'lines', label: 'Líneas', kind: 'lines', hint: '$ orden · ✓ resultado' },
  ],
  badge: [
    { path: 'kicker', label: 'Rótulo', kind: 'text' },
    { path: 'title', label: 'Título', kind: 'text' },
    { path: 'icon', label: 'Icono', kind: 'select', options: ICONS },
  ],
  progress: [
    { path: 'value', label: 'Porcentaje', kind: 'number' },
    { path: 'style', label: 'Estilo', kind: 'select', options: ['ring', 'bar'] },
    { path: 'heading', label: 'Encabezado', kind: 'text' },
    { path: 'caption', label: 'Leyenda', kind: 'text' },
  ],
  highlight: [
    { path: 'text', label: 'Texto', kind: 'longtext' },
    { path: 'source', label: 'Quién lo dice', kind: 'text' },
    { path: 'marks', label: 'Frases a subrayar', kind: 'lines', hint: 'Una por línea' },
  ],
  frame: [
    { path: 'text', label: 'Frase', kind: 'longtext' },
    { path: 'caption', label: 'Leyenda', kind: 'text' },
  ],
  dialog: [
    { path: 'question', label: 'Pregunta', kind: 'text' },
    { path: 'options', label: 'Opciones', kind: 'lines', hint: 'Una por línea, de 2 a 4' },
    { path: 'choice', label: 'Opción elegida', kind: 'number', hint: '1 = la primera' },
  ],
  cta: [
    { path: 'title', label: 'Título', kind: 'text' },
    { path: 'button', label: 'Botón', kind: 'text' },
  ],
}

type Data = Record<string, unknown>

function getPath(data: Data, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, key) => (acc && typeof acc === 'object' ? (acc as Data)[key] : undefined), data)
}

function setPath(data: Data, path: string, value: unknown): Data {
  const [head, ...rest] = path.split('.')
  if (!rest.length) return { ...data, [head!]: value }
  const child = data[head!] && typeof data[head!] === 'object' ? (data[head!] as Data) : {}
  return { ...data, [head!]: setPath(child, rest.join('.'), value) }
}

const str = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '')
const splitLines = (raw: string) => raw.split('\n').map((l) => l.trim()).filter(Boolean)
const numeric = (raw: string) => /^-?\d+([.,]\d+)?$/.test(raw.trim())

/** Valor de un campo como texto editable. */
export function fieldText(field: SceneField, data: Data): string {
  const value = getPath(data, field.path)
  if (field.kind === 'lines') return Array.isArray(value) ? value.map(str).join('\n') : ''
  if (field.kind === 'pairs') {
    return Array.isArray(value)
      ? value.map((row) => `${str((row as Data)?.label)}: ${str((row as Data)?.value)}`).join('\n')
      : ''
  }
  if (field.kind === 'steps') {
    return Array.isArray(value)
      ? value
          .map((row) => {
            const { label, text } = (row || {}) as Data
            return text ? `${str(label)} | ${str(text)}` : str(label)
          })
          .join('\n')
      : ''
  }
  return str(value)
}

/** Aplica el texto editado de un campo sobre `data` y lo devuelve (sin mutar). */
export function applyFieldText(field: SceneField, data: Data, raw: string): Data {
  let value: unknown
  if (field.kind === 'lines') value = splitLines(raw)
  else if (field.kind === 'pairs') {
    value = splitLines(raw).map((line) => {
      const at = line.lastIndexOf(':')
      const label = at >= 0 ? line.slice(0, at).trim() : line
      const n = at >= 0 ? Number(line.slice(at + 1).trim().replace(',', '.')) : NaN
      return { label, value: Number.isFinite(n) ? n : 0 }
    })
  } else if (field.kind === 'steps') {
    value = splitLines(raw).map((line) => {
      const [label, ...text] = line.split('|')
      const body = text.join('|').trim()
      return body ? { label: label!.trim(), text: body } : { label: label!.trim() }
    })
  } else if (field.kind === 'number') {
    const n = Number(raw.trim().replace(',', '.'))
    value = raw.trim() && Number.isFinite(n) ? n : undefined
  } else if (field.path === 'value' && numeric(raw)) {
    value = Number(raw.trim().replace(',', '.'))
  } else value = raw
  const empty = value === undefined || value === '' || (Array.isArray(value) && !value.length)
  if (empty) {
    const [head, ...rest] = field.path.split('.')
    if (!rest.length) {
      const { [head!]: _drop, ...keep } = data
      return keep
    }
    return setPath(data, field.path, Array.isArray(value) ? [] : '')
  }
  return setPath(data, field.path, value)
}
