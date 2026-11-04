import {
  findVideoLook,
  narrationBudget,
  SCENE_TYPE_CATALOG,
  type SceneType,
} from '@agc/shared'
import { BLEND_MODES } from '@agc/shared/client'
import { chatJson } from './openrouter.js'
import { isJobStoppedError } from './common.js'

/** Tipos que el modo `motion` puede pedir: gráficos puros ya implementados en Remotion. */
export const MOTION_SCENE_TYPES = SCENE_TYPE_CATALOG.filter(
  (row) => row.implemented && row.media !== 'required',
).map((row) => row.key) as SceneType[]

const IMAGE_SCENE_TYPES: SceneType[] = ['split', 'gallery']
const BADGE_ICONS = ['bolt', 'star', 'heart', 'shield', 'flame', 'clock', 'chart', 'lock', 'check']

export type MotionScene = {
  narration: string
  type: SceneType
  label: string
  data: Record<string, unknown>
}

export type MotionScriptResult = {
  title: string
  summary: string
  scenes: MotionScene[]
  fallback?: boolean
}

const MAX_TITLE = 90
const MAX_ITEM = 60

function clip(value: unknown, max: number): string {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}

/** Como `clip`, pero conserva un espacio inicial (" €/m²") para que el sufijo no quede pegado al número. */
function clipKeepLead(value: unknown, max: number): string {
  const raw = String(value ?? '')
  return (/^\s/.test(raw) ? ' ' : '') + clip(raw, max)
}

function firstWords(value: string, count: number): string {
  return value.split(/\s+/).filter(Boolean).slice(0, count).join(' ')
}

/**
 * Deja cada escena en un estado que Remotion sabe dibujar: tipo permitido y datos mínimos.
 * Si el modelo devolvió algo incompleto (cifra sin valor, lista de un ítem), cae a `title`.
 */
function pickImageFile(value: unknown, imageFiles: string[]): string {
  // Al reanudar tras la revisión los datos ya traen el nombre de archivo en vez del número.
  if (typeof value === 'string' && imageFiles.includes(value)) return value
  const n = Number(value)
  return Number.isInteger(n) && n >= 1 && n <= imageFiles.length ? imageFiles[n - 1]! : ''
}

/** Escenas que pueden llevar una foto propia de fondo (`data.bg`). */
export const BACKGROUND_SCENE_TYPES: SceneType[] = [
  'title', 'cta', 'kinetic', 'quote', 'stat',
  'list', 'compare', 'chart', 'timeline', 'progress', 'highlight', 'badge',
]

export function normalizeMotionScene(
  raw: Partial<MotionScene> | undefined,
  fallbackTitle: string,
  /** Archivos de imagen propios; el modelo los cita por número (1 = primero). */
  imageFiles: string[] = [],
): MotionScene {
  const scene = normalizeBase(raw, fallbackTitle, imageFiles)
  const rawData = (raw?.data && typeof raw.data === 'object' ? raw.data : {}) as Record<string, unknown>
  const bg = BACKGROUND_SCENE_TYPES.includes(scene.type) ? pickImageFile(rawData.bg, imageFiles) : ''
  if (!bg) return scene
  const blend = (BLEND_MODES as readonly string[]).includes(String(rawData.blend)) ? String(rawData.blend) : ''
  return { ...scene, data: { ...scene.data, bg, ...(blend ? { blend } : {}) } }
}

function normalizeBase(
  raw: Partial<MotionScene> | undefined,
  fallbackTitle: string,
  imageFiles: string[],
): MotionScene {
  const narration = clip(raw?.narration, 600)
  const label = clip(raw?.label, 40)
  const data = (raw?.data && typeof raw.data === 'object' ? raw.data : {}) as Record<string, unknown>
  const allowed = imageFiles.length ? [...MOTION_SCENE_TYPES, ...IMAGE_SCENE_TYPES] : MOTION_SCENE_TYPES
  const type = allowed.includes(raw?.type as SceneType) ? (raw!.type as SceneType) : 'title'
  const pick = (value: unknown) => pickImageFile(value, imageFiles)
  const asTitle = (): MotionScene => ({
    narration,
    type: 'title',
    label,
    data: { title: clip(data.title, MAX_TITLE) || label || firstWords(fallbackTitle || narration, 9) },
  })

  if (type === 'stat') {
    const value = typeof data.value === 'number' ? data.value : clip(data.value, 24)
    if (value === '' || (typeof value === 'number' && !Number.isFinite(value))) return asTitle()
    const numeric = typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : value
    return {
      narration,
      type,
      label,
      data: {
        value: numeric,
        prefix: clip(data.prefix, 6),
        suffix: clipKeepLead(data.suffix, 12),
        caption: clip(data.caption, 80),
      },
    }
  }
  if (type === 'list') {
    const items = (Array.isArray(data.items) ? data.items : []).map((item) => clip(item, MAX_ITEM)).filter(Boolean)
    if (items.length < 2) return asTitle()
    return { narration, type, label, data: { heading: clip(data.heading, MAX_TITLE), items: items.slice(0, 5) } }
  }
  if (type === 'quote') {
    const text = clip(data.text ?? data.quote, 160)
    if (!text) return asTitle()
    return { narration, type, label, data: { text, author: clip(data.author, 60) } }
  }
  if (type === 'compare') {
    const side = (value: unknown) => {
      const row = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
      const points = (Array.isArray(row.points) ? row.points : []).map((p) => clip(p, 40)).filter(Boolean)
      return { title: clip(row.title, 28), points: points.slice(0, 4) }
    }
    const left = side(data.left)
    const right = side(data.right)
    if (!left.title || !right.title || !left.points.length || !right.points.length) return asTitle()
    return { narration, type, label, data: { heading: clip(data.heading, MAX_TITLE), left, right } }
  }
  if (type === 'chart') {
    const items = (Array.isArray(data.items) ? data.items : [])
      .map((row) => {
        const r = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>
        return { label: clip(r.label, 28), value: Number(r.value) }
      })
      .filter((row) => row.label && Number.isFinite(row.value) && row.value >= 0)
    if (items.length < 2) return asTitle()
    return { narration, type, label, data: { heading: clip(data.heading, MAX_TITLE), unit: clipKeepLead(data.unit, 8), items: items.slice(0, 5) } }
  }
  if (type === 'timeline') {
    const steps = (Array.isArray(data.steps) ? data.steps : [])
      .map((row) => {
        const r = (row && typeof row === 'object' ? row : typeof row === 'string' ? { label: row } : {}) as Record<string, unknown>
        return { label: clip(r.label, 24), text: clip(r.text, 32) }
      })
      .filter((row) => row.label)
    if (steps.length < 2) return asTitle()
    return { narration, type, label, data: { heading: clip(data.heading, MAX_TITLE), steps: steps.slice(0, 5) } }
  }
  if (type === 'kinetic') {
    const text = clip(data.text, 120)
    if (!text) return asTitle()
    const emphasis = (Array.isArray(data.emphasis) ? data.emphasis : []).map((w) => clip(w, 24)).filter(Boolean)
    return { narration, type, label, data: { text, emphasis: emphasis.slice(0, 3) } }
  }
  if (type === 'split') {
    const image = pick(data.image)
    const title = clip(data.title, 60)
    if (!image || !title) return asTitle()
    return { narration, type, label, data: { title, body: clip(data.body, 90), image, side: data.side === 'right' ? 'right' : 'left' } }
  }
  if (type === 'gallery') {
    const images = [...new Set((Array.isArray(data.images) ? data.images : []).map(pick).filter(Boolean))]
    if (images.length < 2) return asTitle()
    return { narration, type, label, data: { heading: clip(data.heading, MAX_TITLE), images: images.slice(0, 4) } }
  }
  if (type === 'terminal') {
    const lines = (Array.isArray(data.lines) ? data.lines : []).map((l) => clip(l, 64)).filter(Boolean)
    if (!lines.length) return asTitle()
    return { narration, type, label, data: { title: clip(data.title, 40), lines: lines.slice(0, 6) } }
  }
  if (type === 'badge') {
    const title = clip(data.title, 40)
    if (!title) return asTitle()
    const icon = BADGE_ICONS.includes(String(data.icon)) ? String(data.icon) : 'star'
    return { narration, type, label, data: { kicker: clip(data.kicker, 28), title, icon } }
  }
  if (type === 'progress') {
    const value = Number(data.value)
    if (!Number.isFinite(value) || value < 0 || value > 100) return asTitle()
    const total = Number(data.total)
    return {
      narration,
      type,
      label,
      data: {
        value,
        style: data.style === 'bar' ? 'bar' : 'ring',
        ...(Number.isFinite(total) && total > 0 && total <= 99 ? { total } : {}),
        heading: clip(data.heading, 60),
        caption: clip(data.caption, 80),
      },
    }
  }
  if (type === 'highlight') {
    const body = clip(data.text, 200)
    if (!body) return asTitle()
    const marks = (Array.isArray(data.marks) ? data.marks : []).map((m) => clip(m, 30)).filter(Boolean)
    return { narration, type, label, data: { text: body, source: clip(data.source, 40), marks: marks.slice(0, 3) } }
  }
  if (type === 'frame') {
    const body = clip(data.text, 90)
    if (!body) return asTitle()
    return { narration, type, label, data: { text: body, caption: clip(data.caption, 60) } }
  }
  if (type === 'dialog') {
    const question = clip(data.question, 90)
    const options = (Array.isArray(data.options) ? data.options : []).map((o) => clip(o, 40)).filter(Boolean).slice(0, 4)
    if (!question || options.length < 2) return asTitle()
    const choice = Math.min(options.length, Math.max(1, Math.round(Number(data.choice)) || 1))
    return { narration, type, label, data: { question, options, choice } }
  }
  if (type === 'cta') {
    const title = clip(data.title, MAX_TITLE) || label || firstWords(narration, 8)
    return { narration, type, label, data: { title, button: clip(data.button, 28) } }
  }
  return asTitle()
}

/**
 * Guión para el modo 100 % Remotion: además de la narración, el modelo elige el tipo
 * de cada escena gráfica y sus datos. No hay clips ni stock.
 */
/** Menos escenas que esto cuenta como respuesta corta y se pide otra vez. */
export function minAcceptableScenes(sceneCount: number) {
  return Math.min(sceneCount, Math.max(2, Math.ceil(sceneCount * 0.7)))
}

const dataText = (data: Record<string, unknown>) => data.title ?? data.text ?? data.heading

/**
 * Convierte lo que devolvió el modelo en el guion final: escenas válidas (máximo `max`), primera
 * `title`, última `cta` y nunca tres escenas del mismo tipo seguidas.
 */
export function shapeMotionScenes(
  raw: unknown,
  opts: { title: string; max: number; imageFiles?: string[] },
): MotionScene[] {
  const rows = Array.isArray(raw) ? (raw as Partial<MotionScene>[]) : []
  const scenes = rows
    .slice(0, opts.max)
    .map((scene) => normalizeMotionScene(scene, opts.title, opts.imageFiles || []))
    .filter((scene) => scene.narration)
  if (scenes.length > 1) {
    const first = scenes[0]!
    if (first.type !== 'title') {
      scenes[0] = { ...first, type: 'title', data: { title: clip(dataText(first.data), MAX_TITLE) || first.label || firstWords(first.narration, 9) } }
    }
    const last = scenes[scenes.length - 1]!
    if (last.type !== 'cta') {
      scenes[scenes.length - 1] = {
        ...last,
        type: 'cta',
        data: { title: clip(dataText(last.data), MAX_TITLE) || last.label || firstWords(last.narration, 8), button: '' },
      }
    }
  }
  return breakRuns(scenes)
}

/** Reemplaza la tercera escena de una racha del mismo tipo por otra de texto que solo necesita la narración. */
function breakRuns(scenes: MotionScene[]): MotionScene[] {
  const out = [...scenes]
  for (let i = 2; i < out.length - 1; i++) {
    const type = out[i]!.type
    if (out[i - 1]!.type !== type || out[i - 2]!.type !== type) continue
    const around = new Set<SceneType>([type, out[i - 1]!.type, out[i + 1]!.type])
    const options: SceneType[] = ['kinetic', 'highlight', 'quote']
    const next = options.find((option) => !around.has(option)) || options.find((option) => option !== type)!
    out[i] = textSceneFrom(out[i]!, next)
  }
  return out
}

function textSceneFrom(scene: MotionScene, type: SceneType): MotionScene {
  const base = { narration: scene.narration, label: scene.label }
  if (type === 'highlight') return { ...base, type, data: { text: clip(scene.narration, 200), source: '', marks: [] } }
  if (type === 'quote') return { ...base, type, data: { text: clip(scene.narration, 160), author: '' } }
  const longest = scene.narration.split(/\s+/).reduce((best, word) => (word.length > best.length ? word : best), '')
  return { ...base, type: 'kinetic', data: { text: clip(scene.narration, 120), emphasis: longest.length >= 5 ? [longest.replace(/[.,;:!?¿¡]/g, '')] : [] } }
}

/** Catálogo de tipos que se le explica al modelo, común al guión completo y a regenerar una escena. */
export const SCENE_TYPE_DOCS = `Tipos permitidos (campo "type") y su "data":
- "title": { "title": string (máx 9 palabras), "subtitle": string opcional }   ← apertura, cambio de tema, idea central
- "stat": { "value": número o texto corto, "prefix": string opcional, "suffix": string opcional (ej. "%", " €/m²"), "caption": string (qué mide) }   ← SOLO si el pedido trae esa cifra
- "list": { "heading": string, "items": [2 a 5 frases de máx 6 palabras] }   ← pasos, requisitos, ventajas
- "quote": { "text": string, "author": string opcional }   ← frase destacada o promesa del pedido
- "compare": { "heading": string opcional, "left": { "title": string, "points": [2 a 4 frases de máx 5 palabras] }, "right": { "title": string, "points": [...] } }   ← dos opciones, antes/después
- "chart": { "heading": string, "unit": string opcional (ej. "%"), "items": [{ "label": string, "value": número }] (2 a 5) }   ← SOLO si el pedido trae esos valores
- "timeline": { "heading": string, "steps": [{ "label": string (máx 3 palabras), "text": string opcional (máx 4 palabras) }] (2 a 5) }   ← proceso o etapas
- "kinetic": { "text": string (máx 14 palabras), "emphasis": [1 a 3 palabras del texto] }   ← frase clave que se quiere grabar
- "terminal": { "title": string opcional, "lines": [2 a 5 líneas cortas, máx 60 caracteres; empieza con "$" o ">" una orden, con "✓" un resultado bueno] }   ← cómo funciona algo técnico, pasos de un proceso, ejemplo de uso
- "badge": { "kicker": string (ej. "La primera", máx 3 palabras), "title": string (máx 4 palabras), "icon": uno de bolt|star|heart|shield|flame|clock|chart|lock|check }   ← presentar una función, ventaja o capítulo numerado
- "progress": { "value": 0 a 100, "style": "ring" | "bar", "heading": string, "caption": string }   ← SOLO si el pedido trae ese porcentaje
- "highlight": { "text": frase o mensaje de 10 a 30 palabras tomado del pedido, "source": string opcional (quién lo dice), "marks": [1 a 3 palabras o frases del text a subrayar] }   ← cita textual o dato clave que se subraya
- "frame": { "text": frase corta y potente (máx 12 palabras), "caption": string opcional }   ← una idea que merece un marco que se dibuja alrededor
- "dialog": { "question": string (máx 12 palabras), "options": [2 a 4 respuestas de máx 6 palabras], "choice": número de la opción buena (1 = la primera) }   ← pregunta del espectador o decisión con una respuesta recomendada
- "split": { "title": string (máx 6 palabras), "body": string opcional, "image": número de imagen, "side": "left" | "right" }   ← presentar un producto, lugar o persona con su imagen. SOLO si hay imágenes del cliente
- "gallery": { "heading": string, "images": [2 a 4 números de imagen distintos] }   ← mostrar varias imágenes juntas. SOLO si hay imágenes del cliente
- "cta": { "title": string, "button": string (máx 3 palabras) }   ← cierre con llamado a la acción
`

export async function writeMotionScript(input: {
  prompt: string
  language: string
  durationSec?: number
  bumper?: string | null
  clipSec?: number
  videoLook?: string | null
  /** Archivos de imagen propios ya guardados en la carpeta pública. */
  imageFiles?: string[]
  /** Qué muestra cada imagen (misma posición que `imageFiles`); vacío si la visión falló. */
  imageNotes?: { label: string; notes: string }[]
}): Promise<MotionScriptResult> {
  const imageFiles = input.imageFiles || []
  const budget = narrationBudget(input.durationSec, null, input.bumper, input.clipSec)
  const look = findVideoLook(input.videoLook)
  const wordsPerScene = budget.wordsPerScene
  const prompt = `Eres guionista y director de arte de videos animados SIN metraje: todo se dibuja por código (texto, cifras, listas). Cada escena tiene un tipo gráfico (13 disponibles).

${SCENE_TYPE_DOCS}

${imageFiles.length ? `Imágenes del cliente (numeradas, usa su número en "split" y "gallery"):\n${imageFiles.map((_, i) => `${i + 1}. ${input.imageNotes?.[i]?.label ? `${input.imageNotes[i]!.label} · ${input.imageNotes[i]!.notes}` : 'sin descripción'}`).join('\n')}\nPon cada imagen en la escena cuya narración trate de lo que muestra; si la narración no tiene relación con la imagen, no la uses. Máximo una escena "split" por imagen y una "gallery".\nOpcional: en las escenas "title", "cta", "kinetic", "quote", "stat", "list", "compare", "chart", "timeline", "progress", "highlight" o "badge" puedes añadir "bg": número de una imagen que ilustre esa escena, para usarla de fondo (máximo 2 escenas con fondo, no repitas la imagen de un "split"). Con "bg" puedes añadir "blend": "multiply", "screen", "overlay" o "soft-light" para fundir la foto con el color de la marca en vez de mostrarla tal cual (úsalo solo si queda mejor).\n\n` : ''}Reglas:
- Idioma de salida: ${input.language}
- EXACTAMENTE ${budget.sceneCount} escenas. Cada narration: ${Math.max(8, wordsPerScene - 3)} a ${wordsPerScene + 2} palabras, frases naturales para voz.
- Primera escena "title" (gancho). Última escena "cta".
- Alterna tipos: no repitas el mismo tipo más de dos veces seguidas. Usa "list" y "stat" cuando el contenido lo permita; "badge" para presentar cada función o ventaja; "terminal" y "highlight" cuando el tema sea técnico o haya un texto que citar.
- No inventes cifras, precios ni promesas que el pedido no mencione. Sin cifra real, no uses "stat" ni "chart".
- "label": etiqueta corta de sección (máx 4 palabras) en ${input.language}.
- Estilo "${look.label}": ${look.scriptTitleHint}.
- title: titular corto del video (máx 8 palabras). summary: 3 a 4 frases.

Responde SOLO JSON:
{ "title": string, "summary": string, "scenes": [{ "narration": string, "type": string, "label": string, "data": object }] }

Pedido del cliente:
${input.prompt.slice(0, 6000)}`

  try {
    let parsed = await chatJson<MotionScriptResult>({ prompt, temperature: 0.4, timeoutMs: 25_000 })
    let title = clip(parsed.title, 120) || firstWords(input.prompt, 8) || 'Video'
    let scenes = shapeMotionScenes(parsed.scenes, { title, max: budget.sceneMax, imageFiles })
    if (scenes.length < minAcceptableScenes(budget.sceneCount)) {
      // El modelo se quedó corto: una segunda oportunidad diciéndole cuántas escenas dio y cuántas faltan.
      const again = await chatJson<MotionScriptResult>({
        prompt: `${prompt}\n\nTu respuesta anterior tuvo ${scenes.length} escenas válidas. Necesito EXACTAMENTE ${budget.sceneCount}. Devuelve el JSON completo otra vez.`,
        temperature: 0.4,
        timeoutMs: 25_000,
      })
      const retried = shapeMotionScenes(again.scenes, { title: clip(again.title, 120) || title, max: budget.sceneMax, imageFiles })
      if (retried.length > scenes.length) {
        parsed = again
        title = clip(again.title, 120) || title
        scenes = retried
      }
    }
    if (scenes.length < 2 && budget.sceneCount > 1) throw new Error('El modelo no devolvió escenas suficientes')
    return { title, summary: clip(parsed.summary, 1200) || title, scenes }
  } catch (err) {
    if (isJobStoppedError(err)) throw err
    console.warn('guión motion LLM falló · fallback local:', err instanceof Error ? err.message : err)
    return fallbackMotionScript(input.prompt, budget.sceneCount, wordsPerScene)
  }
}

/** Sin LLM: trocea el pedido en escenas `title` para poder revisar y rehacer. */
export function fallbackMotionScript(prompt: string, sceneCount: number, wordsPerScene: number): MotionScriptResult {
  const words = prompt.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
  const title = firstWords(prompt, 8) || 'Video'
  const scenes: MotionScene[] = []
  for (let i = 0; i < sceneCount; i++) {
    const chunk = words.slice(i * wordsPerScene, (i + 1) * wordsPerScene)
    const narration = chunk.length ? chunk.join(' ') : i === 0 ? title : ''
    if (!narration) break
    scenes.push({
      narration,
      type: 'title',
      label: '',
      data: { title: firstWords(narration, 9) },
    })
  }
  if (!scenes.length) scenes.push({ narration: title, type: 'title', label: '', data: { title } })
  return { title, summary: `Video breve sobre ${clip(prompt, 220)}.`, scenes, fallback: true }
}

/**
 * Reescribe una sola escena del guión: mismo hilo que sus vecinas, otro tipo gráfico por defecto
 * (o el que pida la indicación del usuario). Devuelve null si el modelo no responde o no sirve.
 */
export async function rewriteMotionScene(input: {
  prompt: string
  language: string
  title: string
  scenes: MotionScene[]
  index: number
  hint?: string
  imageFiles?: string[]
  imageNotes?: { label: string; notes: string }[]
}): Promise<MotionScene | null> {
  const imageFiles = input.imageFiles || []
  const current = input.scenes[input.index]
  if (!current) return null
  const around = input.scenes
    .map((scene, i) => `${i + 1}. [${scene.type}] ${scene.narration}${i === input.index ? '   ← ESTA' : ''}`)
    .join('\n')
  const role =
    input.index === 0
      ? 'Es la primera escena: tiene que ser "title" (gancho).'
      : input.index === input.scenes.length - 1
        ? 'Es la última escena: tiene que ser "cta".'
        : `Elige un tipo distinto de "${current.type}"${input.scenes[input.index - 1] ? ` y de "${input.scenes[input.index - 1]!.type}"` : ''}, salvo que la indicación pida otro.`
  const prompt = `Eres guionista y director de arte de videos animados SIN metraje. Reescribe UNA escena de este guion para que quede mejor, sin cambiar de tema.

${SCENE_TYPE_DOCS}
${imageFiles.length ? `Imágenes del cliente (numeradas): ${imageFiles.map((_, i) => `${i + 1}. ${input.imageNotes?.[i]?.label || 'imagen'}`).join(' · ')}\n` : '- Sin imágenes del cliente: no uses "split" ni "gallery".\n'}
Guion completo (la escena a reescribir está marcada):
${around}

Pedido original del cliente:
${input.prompt.slice(0, 3000)}

Reglas:
- Idioma de salida: ${input.language}
- ${role}
- La narración debe tener un largo parecido al de la actual (${current.narration.split(/\s+/).filter(Boolean).length} palabras) y encajar entre la anterior y la siguiente.
- No inventes cifras ni promesas que el pedido no mencione.
${input.hint?.trim() ? `- Indicación del usuario (tiene prioridad): ${clip(input.hint, 300)}\n` : ''}
Responde SOLO JSON: { "narration": string, "type": string, "label": string, "data": object }`
  try {
    const raw = await chatJson<Partial<MotionScene>>({ prompt, temperature: 0.7, timeoutMs: 25_000 })
    const scene = normalizeMotionScene(raw, input.title, imageFiles)
    if (!scene.narration) return null
    // Si el modelo se quedó sin datos válidos y cayó a title, no vale como mejora: se descarta.
    if (scene.type === 'title' && raw.type && raw.type !== 'title' && input.index !== 0) return null
    return scene
  } catch (err) {
    if (isJobStoppedError(err)) throw err
    console.warn('regenerar escena falló:', err instanceof Error ? err.message : err)
    return null
  }
}
