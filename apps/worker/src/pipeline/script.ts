import {
  countWords,
  findVideoLook,
  findVisualStyle,
  narrationBudget,
  type VisualStyle,
} from '@agc/shared'
import { chatJson } from './openrouter.js'
import { isJobStoppedError } from './common.js'

export type ScriptScene = {
  narration: string
  visualQuery: string
  onScreenTitle?: string
  imagePrompt?: string
  visualSource?: 'avatar' | 'stock'
  setting?: string
  action?: string
}

export type ScriptCastMember = { name: string; look: string }

export type ScriptResult = {
  title: string
  summary: string
  scenes: ScriptScene[]
  cast?: ScriptCastMember[]
  fallback?: boolean
}

/**
 * Guión hablado a partir de un prompt libre. visuals='stock' pide queries de
 * stock reales; visuals='ai' pide imagePrompt por escena + elenco bajo el estilo.
 */
export async function writeScript(input: {
  prompt: string
  language: string
  visuals?: 'stock' | 'ai'
  style?: VisualStyle | string
  durationSec?: number
  videoModel?: string | null
  bumper?: string | null
  clipSec?: number
  videoLook?: string | null
}): Promise<ScriptResult> {
  const visuals = input.visuals || 'stock'
  const budget = narrationBudget(input.durationSec, input.videoModel, input.bumper, input.clipSec)
  const editorial = visuals === 'stock' ? findVideoLook(input.videoLook) : null
  const style = visuals === 'ai' ? findVisualStyle(typeof input.style === 'string' ? input.style : input.style?.key) : null
  const aiBlock =
    visuals === 'ai' && style
      ? `- imagePrompt: prompt en INGLÉS que describe SOLO el contenido de la escena (sujeto, acción, lugar).
  20 a 40 palabras. NO repitas el estilo visual: el sistema lo inyecta. Sin texto ni logos.
- cast: personajes u objetos que se repiten. name + look (materiales, color, cara) YA en el estilo "${style.label}".
  Si no hay elenco recurrente, devolvé [].
  Estilo bloqueado: ${style.label}. ${style.note}.
`
      : ''

  const wordsPerScene = budget.wordsPerScene
  const prompt = `Eres guionista de una mesa de producción de video. Cada TOMA de video dura ${budget.clipSec} segundos. La locución de cada escena DEBE caber en ${budget.speechSec} segundos (~${wordsPerScene} palabras). El video NO se alarga para acomodar la voz: si escribís de más, el cuadro se congela.

Reglas:
- Idioma de salida (title, summary, narration, onScreenTitle): ${input.language}
- EXACTAMENTE ${budget.sceneCount} escenas. Ni una más ni una menos.
- Cada narration: ${Math.max(8, wordsPerScene - 3)} a ${wordsPerScene + 2} palabras. Una o dos frases. Punto y listo.
- Total ${budget.minWords} a ${budget.maxWords} palabras. Pasarte de ${budget.maxWords} es un error.
- Frases completas y naturales para voz.
- Arco: gancho → contexto → desarrollo → detalle → cierre.
- Cada escena aporta algo nuevo; no repitas datos ni rellenes.
- No inventes cifras, precios ni promesas que el pedido no mencione.
- summary: 4 a 5 frases completas que cuenten la idea entera.
- title: titular corto para overlay (máx 8 palabras).${
    editorial
      ? ` Look "${editorial.label}": ${editorial.scriptTitleHint}.`
      : ''
  }
- onScreenTitle: etiqueta corta en ${input.language} (máx 6 palabras).${
    editorial
      ? ` ${editorial.scriptLabelHint}.`
      : ''
  }
- visualQuery: 3 a 6 palabras en INGLÉS para buscar video stock de acción REAL (personas, lugares, objetos).
  Prohibido en visualQuery: animation, animated, illustration, typography, text, infographic, whiteboard, kinetic, 3d, render, motion graphics, savings chart, UI mockup.
  Preferí consultas concretas tipo "delivery rider mexico city", "apartment keys hand", "payroll deposit phone".${
    editorial ? ` Preferí: ${editorial.scriptVisualHint}.` : ''
  }
${aiBlock}
Responde SOLO JSON:
{
  "title": string,
  "summary": string,${
    visuals === 'ai'
      ? `
  "cast": [{ "name": string, "look": string }],`
      : ''
  }
  "scenes": [{ "narration": string, "visualQuery": string, "onScreenTitle": string${
    visuals === 'ai' ? ', "imagePrompt": string' : ''
  } }]
}

Pedido del cliente:
${input.prompt.slice(0, 6000)}`

  try {
    const parsed = await chatJson<ScriptResult>({ prompt, temperature: 0.4, timeoutMs: 20_000 })
    parsed.scenes = (parsed.scenes || []).map((scene) => ({
      ...scene,
      visualQuery: sanitizeVisualQuery(scene.visualQuery || ''),
      ...(visuals === 'ai' ? { imagePrompt: (scene.imagePrompt || '').trim() } : {}),
    }))
    if (visuals === 'ai') {
      parsed.cast = (parsed.cast || [])
        .map((member) => ({
          name: String(member?.name || '').trim().slice(0, 80),
          look: String(member?.look || '').trim().slice(0, 400),
        }))
        .filter((member) => member.name && member.look)
        .slice(0, 8)
    }
    if (!parsed.scenes.length) throw new Error('El modelo no devolvió escenas')
    parsed.scenes = parsed.scenes.slice(0, budget.sceneMax)
    const expanded = fillSceneCount(parsed, budget, input.language, visuals)
    const words = countWords(expanded.scenes.map((s) => s.narration).join(' '))
    if (words > budget.maxWords + 20) {
      expanded.scenes = trimScenes(expanded.scenes, budget.maxWords)
    }
    return expanded
  } catch (err) {
    if (isJobStoppedError(err)) throw err
    console.warn('guión LLM falló · fallback local:', err instanceof Error ? err.message : err)
    return {
      ...fallbackScript({
        prompt: input.prompt,
        language: input.language,
        visuals,
        durationSec: input.durationSec,
        videoModel: input.videoModel,
        bumper: input.bumper,
        clipSec: input.clipSec,
        style: input.style,
      }),
      fallback: true,
    }
  }
}

/**
 * Plan visual: cuántas tomas, qué se ve, qué se busca. Sin locución.
 * La voz se escribe después, midiendo cada clip.
 */
export async function writeShotList(input: {
  prompt: string
  language: string
  style?: VisualStyle | string
  durationSec?: number
  videoModel?: string | null
  bumper?: string | null
}): Promise<ScriptResult> {
  const budget = narrationBudget(input.durationSec, input.videoModel, input.bumper)
  const style = findVisualStyle(typeof input.style === 'string' ? input.style : input.style?.key)
  const prompt = `Eres director de fotografía de una mesa de producción. Armá el PLAN DE TOMAS. Todavía NO hay locución: eso se escribe cuando existan los clips.

Reglas:
- Idioma de salida (title, summary, onScreenTitle): ${input.language}
- EXACTAMENTE ${budget.sceneCount} escenas. Ni una más ni una menos. Cada toma durará ~${budget.clipSec}s.
- Arco visual: gancho → contexto → desarrollo → detalle → cierre.
- Cada escena aporta algo nuevo; no repitas el mismo cuadro.
- No inventes cifras, precios ni promesas que el pedido no mencione.
- summary: 4 a 5 frases que cuenten la idea entera (para el equipo, no se locuta todavía).
- title: titular corto para overlay (máx 8 palabras).
- onScreenTitle: etiqueta corta en ${input.language} (máx 6 palabras).
- visualQuery: 3 a 6 palabras en INGLÉS para buscar video stock de acción REAL.
  Prohibido: animation, animated, illustration, typography, text, infographic, whiteboard, kinetic, 3d, render, motion graphics, savings chart, UI mockup.
- imagePrompt: prompt en INGLÉS que describe SOLO el contenido de la escena (sujeto, acción, lugar).
  20 a 40 palabras. NO repitas el estilo visual: el sistema lo inyecta. Sin texto ni logos.
- cast: personajes u objetos que se repiten. name + look YA en el estilo "${style.label}".
  Si no hay elenco recurrente, devolvé [].
  Estilo bloqueado: ${style.label}. ${style.note}.
- NO incluyas campo narration.

Responde SOLO JSON:
{
  "title": string,
  "summary": string,
  "cast": [{ "name": string, "look": string }],
  "scenes": [{ "visualQuery": string, "onScreenTitle": string, "imagePrompt": string }]
}

Pedido del cliente:
${input.prompt.slice(0, 6000)}`

  try {
    const parsed = await chatJson<ScriptResult>({ prompt, temperature: 0.4, timeoutMs: 20_000 })
    parsed.scenes = (parsed.scenes || []).map((scene) => ({
      ...scene,
      narration: '',
      visualQuery: sanitizeVisualQuery(scene.visualQuery || ''),
      imagePrompt: (scene.imagePrompt || '').trim(),
    }))
    parsed.cast = (parsed.cast || [])
      .map((member) => ({
        name: String(member?.name || '').trim().slice(0, 80),
        look: String(member?.look || '').trim().slice(0, 400),
      }))
      .filter((member) => member.name && member.look)
      .slice(0, 8)
    if (!parsed.scenes.length) throw new Error('El modelo no devolvió escenas')
    parsed.scenes = parsed.scenes.slice(0, budget.sceneMax)
    const filled = fillSceneCount(parsed, budget, input.language, 'ai')
    filled.scenes = filled.scenes.map((scene) => ({ ...scene, narration: '' }))
    return filled
  } catch (err) {
    if (isJobStoppedError(err)) throw err
    console.warn('plan visual LLM falló · fallback local:', err instanceof Error ? err.message : err)
    const fallback = fallbackScript({
      prompt: input.prompt,
      language: input.language,
      visuals: 'ai',
      durationSec: input.durationSec,
      videoModel: input.videoModel,
      bumper: input.bumper,
      style: input.style,
    })
    fallback.scenes = fallback.scenes.map((scene) => ({ ...scene, narration: '' }))
    fallback.fallback = true
    return fallback
  }
}

/** Locución por escena, cabiendo en los segundos reales de cada toma. */
export async function writeNarration(input: {
  prompt: string
  language: string
  title: string
  summary: string
  scenes: {
    onScreenTitle?: string
    imagePrompt?: string
    visualQuery?: string
    speechSec: number
    words: number
  }[]
}): Promise<string[]> {
  const lines = input.scenes
    .map((scene, i) => {
      return `${i + 1}. ${scene.speechSec.toFixed(1)}s · máx ${scene.words} palabras
Título: ${scene.onScreenTitle || '—'}
Still: ${scene.imagePrompt || scene.visualQuery || '—'}`
    })
    .join('\n\n')
  const prompt = `Eres guionista. Las tomas YA existen. Escribí la locución para que quepa EN cada clip. Si te pasás, el audio se acelera y suena mal.

Reglas:
- Idioma: ${input.language}
- Una narration por escena, mismo orden. EXACTAMENTE ${input.scenes.length} entradas.
- Cada escena: una o dos frases, tope de palabras indicado. Frases completas para voz.
- Arco: gancho → contexto → desarrollo → detalle → cierre.
- Cada escena aporta algo nuevo; no repitas.
- No inventes cifras, precios ni promesas que el pedido no mencione.
- Escribí mirando lo que se ve (still), no un texto genérico.

Titular: ${input.title}
Resumen: ${input.summary}

Pedido del cliente:
${input.prompt.slice(0, 4000)}

Tomas:
${lines}

Responde SOLO JSON: { "narrations": string[] }`

  const parsed = await chatJson<{ narrations?: string[] }>({
    prompt,
    temperature: 0.35,
    timeoutMs: 45_000,
  })
  const rows = (parsed.narrations || []).map((row) => String(row || '').trim())
  return input.scenes.map((scene, i) => {
    const text = rows[i] || ''
    if (text) return text
    const fallback = scene.onScreenTitle || scene.imagePrompt || input.title
    return fallback.slice(0, 120)
  })
}

function fillSceneCount(
  parsed: ScriptResult,
  budget: ReturnType<typeof narrationBudget>,
  language: string,
  visuals: 'stock' | 'ai',
): ScriptResult {
  if (parsed.scenes.length >= budget.sceneCount) {
    parsed.scenes = parsed.scenes.slice(0, budget.sceneCount)
    return parsed
  }
  const pad = fallbackScript({
    prompt: parsed.summary || parsed.title || 'video',
    language,
    visuals,
    durationSec: budget.durationSec,
    clipSec: budget.clipSec,
  })
  parsed.scenes = [...parsed.scenes, ...pad.scenes].slice(0, budget.sceneCount)
  return parsed
}

function fallbackScript(input: {
  prompt: string
  language: string
  visuals?: 'stock' | 'ai'
  durationSec?: number
  videoModel?: string | null
  bumper?: string | null
  clipSec?: number
  style?: VisualStyle | string
}): ScriptResult {
  const budget = narrationBudget(input.durationSec, input.videoModel, input.bumper, input.clipSec)
  const visuals = input.visuals || 'stock'
  const topic = input.prompt.replace(/\s+/g, ' ').trim()
  const title = topic.split(/\s+/).slice(0, 8).join(' ') || 'Video'
  const beats = fallbackBeats(budget.sceneCount, input.language)
  const summary =
    input.language.toLowerCase().startsWith('en')
      ? `A short video about ${topic.slice(0, 220)}. Review the script before render.`
      : `Video breve sobre ${topic.slice(0, 220)}. Revisá el guión antes del render.`
  const style = visuals === 'ai' ? findVisualStyle(typeof input.style === 'string' ? input.style : input.style?.key) : null
  return {
    title,
    summary,
    scenes: beats.map((beat, i) => {
      const visualQuery = fallbackVisualQuery(topic, i)
      const narration = fallbackNarration(topic, beat, budget.wordsPerScene, input.language)
      return {
        narration,
        visualQuery,
        onScreenTitle: beat,
        ...(visuals === 'ai'
          ? {
              imagePrompt: `${visualQuery}. ${beat}. Clear subject, natural light, no text.`,
            }
          : {}),
      }
    }),
    ...(visuals === 'ai' && style
      ? { cast: [{ name: 'Lead', look: `A recurring figure already in ${style.label}.` }] }
      : {}),
  }
}

const STOCK_QUERIES = [
  'people walking city street',
  'hands closeup everyday objects',
  'friends talking cafe table',
  'office laptop working desk',
  'night traffic city lights',
  'sunrise landscape wide shot',
  'phone screen notification hands',
  'crowd crossing busy sidewalk',
]

function fallbackVisualQuery(prompt: string, index: number) {
  const fromPrompt = sanitizeVisualQuery(prompt.split(/\s+/).slice(0, 6).join(' '))
  if (index === 0 && fromPrompt && fromPrompt !== 'people working city street') return fromPrompt
  return STOCK_QUERIES[index % STOCK_QUERIES.length]!
}

function fallbackBeats(count: number, language: string) {
  const es = ['Gancho', 'Contexto', 'Desarrollo', 'Detalle', 'Cierre', 'Extra', 'Coda', 'Final']
  const en = ['Hook', 'Context', 'Build', 'Detail', 'Close', 'Extra', 'Coda', 'End']
  const pool = language.toLowerCase().startsWith('en') ? en : es
  return Array.from({ length: count }, (_, i) => pool[i % pool.length]!)
}

function fallbackNarration(topic: string, beat: string, words: number, language: string) {
  const en = language.toLowerCase().startsWith('en')
  const raw = en
    ? `${beat}. ${topic}. This scene adds a new beat and stays short for voice.`
    : `${beat}. ${topic}. Esta escena aporta algo nuevo y cabe en la locución.`
  return raw.split(/\s+/).slice(0, Math.max(8, words)).join(' ')
}

/** 3–5 frases de movimiento por escena: personajes, objetos y entorno. */
export async function writeMotionActions(input: {
  language: string
  styleLabel: string
  scenes: {
    narration?: string
    imagePrompt?: string
    onScreenTitle?: string
    motionMode?: string
  }[]
}): Promise<string[]> {
  const prompt = `Eres director de animación image-to-video. Para cada still, describe el movimiento de TODOS los elementos gráficos visibles. Idioma: ${input.language}.
Estilo visual ya cerrado: ${input.styleLabel}. No lo redescribas.

Por escena, 3 a 5 frases que cubran:
1. Personajes: cuerpo, manos, mirada, habla, desplazamiento (dirección y ritmo).
2. Objetos y utilería: qué se toma, gira, cae, se enciende, se llena, se desplaza.
3. Entorno: tela, vapor, lluvia, tráfico, sombras, luces, maquinaria, multitud, animales.
4. Un beat de inicio → medio → final del clip.

Reglas:
- Cada elemento que PUEDA moverse tiene una acción concreta. No dejes el cuadro congelado.
- Prohibido como única acción: zoom, paneo, Ken Burns, "la cámara se acerca", "la imagen cobra vida".
- No inventes personas ni objetos que la still no describa.
- Si la escena marca solo paneo, devolvé una cadena vacía para esa entrada.
- Una entrada por escena, mismo orden.

Escenas:
${input.scenes
  .map((scene, i) => {
    const paneo = scene.motionMode === 'ken_burns' ? ' [SOLO PANEO: actions=""]' : ''
    return `${i + 1}.${paneo} Título: ${scene.onScreenTitle || '—'}
Cuadro: ${scene.imagePrompt || '—'}
Locución (si hay): ${scene.narration || 'todavía no hay locución; animá lo visible'}`
  })
  .join('\n\n')}

Responde SOLO JSON: { "actions": string[] }`

  try {
    const parsed = await chatJson<{ actions?: string[] }>({
      prompt,
      temperature: 0.45,
      timeoutMs: 45_000,
    })
    const actions = (parsed.actions || []).map((row) => String(row || '').trim())
    return input.scenes.map((scene, i) => {
      if (scene.motionMode === 'ken_burns') return ''
      const action = actions[i]
      if (action) return action
      return fallbackMotion(scene)
    })
  } catch {
    return input.scenes.map((scene) => (scene.motionMode === 'ken_burns' ? '' : fallbackMotion(scene)))
  }
}

function fallbackMotion(scene: { narration?: string; imagePrompt?: string }) {
  const beat =
    (scene.imagePrompt || scene.narration || 'El cuadro').split(/[.!?]/)[0] ||
    scene.imagePrompt ||
    scene.narration ||
    'El cuadro'
  const still = scene.imagePrompt ? ` En el cuadro: ${scene.imagePrompt}.` : ''
  return `${beat}. Los personajes caminan, gesticulan y se miran; las manos usan objetos; tela, vapor o luz de fondo se mueven.${still}`
}

export function sanitizeVisualQuery(query: string) {
  const banned =
    /\b(animation|animated|illustration|typography|infographic|whiteboard|kinetic|motion\s*graphics?|3d|render|mockup|ui|text overlay|savings chart)\b/gi
  const cleaned = query.replace(banned, ' ').replace(/[^\w\s,-]/g, ' ').replace(/\s+/g, ' ').trim()
  return cleaned || 'people working city street'
}

function presenterSlot(index: number, count: number): 'avatar' | 'stock' {
  if (index === 0 || index === count - 1) return 'avatar'
  if (count >= 6 && index === Math.floor(count / 2)) return 'avatar'
  return 'stock'
}

/**
 * Plan mixto: el presentador abre y cierra; el medio es stock.
 * `setting` es solo lugar, ropa y fondo. La cara viene del retrato guardado.
 */
export async function writePresenterShotList(input: {
  prompt: string
  language: string
  person: string
  scenario: string
  durationSec?: number
  bumper?: string | null
}): Promise<ScriptResult> {
  const budget = narrationBudget(input.durationSec, 'bytedance/seedance-2.0-fast', input.bumper)
  const prompt = `Eres director de un video con UN presentador y tomas de stock. Armá el PLAN. Todavía NO hay locución.

Reglas:
- Idioma de title, summary y onScreenTitle: ${input.language}
- EXACTAMENTE ${budget.sceneCount} escenas.
- La primera y la última son "avatar" (el presentador habla a cámara).
- El resto es "stock", salvo que el arco necesite una toma más del presentador en el medio.
- Al menos una escena es stock si hay 3 o más.
- visualQuery: 3 a 6 palabras en INGLÉS para video stock de acción real. En escenas avatar, una query corta del lugar.
- setting (solo escenas avatar): lugar, ropa y fondo de ESA toma, en INGLÉS, 15 a 35 palabras.
  Cada toma avatar cambia de lugar, ropa o fondo. No describas la cara: la identidad ya está fija.
  Escenario de partida del cliente: ${input.scenario}
- action (solo escenas avatar): qué HACE en esa toma, en INGLÉS, 10 a 25 palabras
  (gesto, objeto en la mano, si camina o se queda). Espaciá las tomas avatar: no repitas la misma acción.
- imagePrompt: igual que setting en avatar; en stock, qué se ve en el clip.
- NO incluyas narration ni redescribas a la persona.
- No inventes cifras ni promesas que el pedido no mencione.

Persona (solo contexto, no la repitas en setting): ${input.person || 'avatar ya guardado'}

Pedido:
${input.prompt.slice(0, 5000)}

Responde SOLO JSON:
{
  "title": string,
  "summary": string,
  "scenes": [{ "visualSource": "avatar" | "stock", "visualQuery": string, "onScreenTitle": string, "imagePrompt": string, "setting": string, "action": string }]
}`
  try {
    const parsed = await chatJson<ScriptResult>({ prompt, temperature: 0.4, timeoutMs: 25_000 })
    const scenes = (parsed.scenes || []).slice(0, budget.sceneCount).map((scene, i, arr) => {
      const count = Math.max(arr.length, budget.sceneCount)
      const source = scene.visualSource === 'avatar' || scene.visualSource === 'stock' ? scene.visualSource : presenterSlot(i, count)
      return {
        narration: '',
        visualQuery: sanitizeVisualQuery(scene.visualQuery || scene.imagePrompt || 'city street'),
        onScreenTitle: scene.onScreenTitle || '',
        imagePrompt: (scene.imagePrompt || scene.setting || input.scenario).trim(),
        visualSource: source,
        setting: (scene.setting || input.scenario).trim(),
        action: (scene.action || '').trim(),
      }
    })
    while (scenes.length < budget.sceneCount) {
      const i = scenes.length
      const source = presenterSlot(i, budget.sceneCount)
      scenes.push({
        narration: '',
        visualQuery: source === 'avatar' ? 'presenter speaking' : 'people working city',
        onScreenTitle: '',
        imagePrompt: input.scenario,
        visualSource: source,
        setting: input.scenario,
        action: source === 'avatar' ? 'faces the camera and speaks' : '',
      })
    }
    const sources = scenes.map((scene) => scene.visualSource)
    sources[0] = 'avatar'
    sources[sources.length - 1] = 'avatar'
    if (sources.length >= 3 && !sources.includes('stock')) sources[1] = 'stock'
    scenes.forEach((scene, i) => {
      scene.visualSource = sources[i]!
    })
    return {
      title: parsed.title || 'Presentador',
      summary: parsed.summary || input.prompt.slice(0, 280),
      scenes,
      cast: [],
    }
  } catch (err) {
    if (isJobStoppedError(err)) throw err
    console.warn('plan presentador falló · fallback:', err instanceof Error ? err.message : err)
    const scenes: ScriptScene[] = Array.from({ length: budget.sceneCount }, (_, i) => {
      const visualSource = presenterSlot(i, budget.sceneCount)
      return {
        narration: '',
        visualQuery: visualSource === 'avatar' ? 'presenter close up' : 'city street detail',
        onScreenTitle: '',
        imagePrompt: input.scenario,
        visualSource,
        setting: input.scenario,
        action: visualSource === 'avatar' ? 'faces the camera and speaks, hands visible' : '',
      }
    })
    return {
      title: 'Presentador',
      summary: input.prompt.slice(0, 280),
      scenes,
      cast: [],
      fallback: true,
    }
  }
}

function trimScenes(scenes: ScriptScene[], maxWords: number): ScriptScene[] {
  const joined = scenes.map((s) => s.narration).join(' ')
  const words = joined.split(/\s+/).slice(0, maxWords)
  let remaining = words
  return scenes.map((scene) => {
    const n = Math.max(
      8,
      Math.round((scene.narration.split(/\s+/).length / joined.split(/\s+/).length) * words.length),
    )
    const chunk = remaining.slice(0, n)
    remaining = remaining.slice(n)
    return { ...scene, narration: chunk.join(' ') }
  })
}

export type StockSceneRewrite = { narration: string; visualQuery: string; onScreenTitle: string }

/** Valida la respuesta del modelo al reescribir una escena de stock; `null` si no sirve. */
export function normalizeStockRewrite(raw: Partial<StockSceneRewrite> | undefined, current: ScriptScene): StockSceneRewrite | null {
  const narration = String(raw?.narration || '').trim()
  if (!narration) return null
  const asked = String(raw?.visualQuery || '').trim()
  const query = asked ? sanitizeVisualQuery(asked) : ''
  return {
    narration,
    // Una query vacía no vale: se conserva la que ya tenía la escena.
    visualQuery: query || current.visualQuery,
    onScreenTitle: String(raw?.onScreenTitle || '').trim().slice(0, 60) || current.onScreenTitle || '',
  }
}

/** Reescribe una sola escena de un video de stock (narración, título y búsqueda de clip). */
export async function rewriteStockScene(input: {
  prompt: string
  language: string
  title: string
  scenes: ScriptScene[]
  index: number
  hint?: string
}): Promise<StockSceneRewrite | null> {
  const current = input.scenes[input.index]
  if (!current) return null
  const around = input.scenes
    .map((s, i) => `${i === input.index ? '>>> ESCENA A REESCRIBIR' : `Escena ${i + 1}`}: ${s.narration} [búsqueda: ${s.visualQuery}]`)
    .join('\n')
  const prompt = `Eres guionista de videos con clips de stock. Reescribe UNA escena del guion para que quede mejor, sin cambiar de tema.

Guion completo:
${around}

Pedido original del cliente:
${input.prompt.slice(0, 3000)}

Reglas:
- Idioma de la narración y del título en pantalla: ${input.language}
- Narración de largo parecido al actual (${current.narration.split(/\s+/).filter(Boolean).length} palabras), natural para voz, que encaje entre la anterior y la siguiente.
- visualQuery: 3 a 6 palabras en INGLÉS para buscar video stock de acción REAL; distinta de la de las otras escenas.
- onScreenTitle: etiqueta corta (máx 6 palabras).
- No inventes cifras ni promesas que el pedido no mencione.
${input.hint?.trim() ? `- Indicación del usuario (tiene prioridad): ${input.hint.trim().slice(0, 300)}\n` : ''}
Responde SOLO JSON: { "narration": string, "visualQuery": string, "onScreenTitle": string }`
  try {
    const raw = await chatJson<Partial<StockSceneRewrite>>({ prompt, temperature: 0.7, timeoutMs: 25_000 })
    return normalizeStockRewrite(raw, current)
  } catch (err) {
    if (isJobStoppedError(err)) throw err
    console.warn('regenerar escena de stock falló:', err instanceof Error ? err.message : err)
    return null
  }
}
