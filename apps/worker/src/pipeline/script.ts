import {
  countWords,
  findVisualStyle,
  narrationBudget,
  type VisualStyle,
} from '@agc/shared'
import { chatJson } from './openrouter.js'

export type ScriptScene = {
  narration: string
  visualQuery: string
  onScreenTitle?: string
  imagePrompt?: string
}

export type ScriptCastMember = { name: string; look: string }

export type ScriptResult = {
  title: string
  summary: string
  scenes: ScriptScene[]
  cast?: ScriptCastMember[]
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
}): Promise<ScriptResult> {
  const visuals = input.visuals || 'stock'
  const budget = narrationBudget(input.durationSec, input.videoModel, input.bumper)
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
- title: titular corto para overlay (máx 8 palabras).
- onScreenTitle: etiqueta corta en ${input.language} (máx 6 palabras).
- visualQuery: 3 a 6 palabras en INGLÉS para buscar video stock de acción REAL (personas, lugares, objetos).
  Prohibido en visualQuery: animation, animated, illustration, typography, text, infographic, whiteboard, kinetic, 3d, render, motion graphics, savings chart, UI mockup.
  Preferí consultas concretas tipo "delivery rider mexico city", "apartment keys hand", "payroll deposit phone".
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

  const parsed = await chatJson<ScriptResult>({ prompt, temperature: 0.4 })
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
  const expanded = await fillSceneCount(parsed, budget, input.language, visuals)
  const words = countWords(expanded.scenes.map((s) => s.narration).join(' '))
  if (words > budget.maxWords + 20) {
    expanded.scenes = trimScenes(expanded.scenes, budget.maxWords)
  }
  return expanded
}

async function fillSceneCount(
  parsed: ScriptResult,
  budget: ReturnType<typeof narrationBudget>,
  language: string,
  visuals: 'stock' | 'ai',
): Promise<ScriptResult> {
  if (parsed.scenes.length >= budget.sceneCount) {
    parsed.scenes = parsed.scenes.slice(0, budget.sceneCount)
    return parsed
  }
  const prompt = `Este guión tiene ${parsed.scenes.length} escenas y hacen falta EXACTAMENTE ${budget.sceneCount}.
Cada locución: ${budget.wordsPerScene} palabras máximo, para un clip de ${budget.clipSec}s.

Completá escenas nuevas (no alargues las existentes). Conservá title, summary, visualQuery, onScreenTitle${visuals === 'ai' ? ', imagePrompt y cast' : ''}. Idioma: ${language}.

Guión actual:
${JSON.stringify(parsed)}

Responde SOLO JSON con la misma forma y ${budget.sceneCount} escenas.`
  try {
    const retry = await chatJson<ScriptResult>({ prompt, temperature: 0.35 })
    if ((retry.scenes || []).length >= budget.sceneCount) {
      retry.scenes = retry.scenes.slice(0, budget.sceneCount).map((scene) => ({
        ...scene,
        visualQuery: sanitizeVisualQuery(scene.visualQuery || ''),
        ...(visuals === 'ai' ? { imagePrompt: (scene.imagePrompt || '').trim() } : {}),
      }))
      return retry
    }
  } catch {
    /* se queda con las que hay */
  }
  return parsed
}

/** 3–5 frases de movimiento por escena: personajes, objetos y entorno. */
export async function writeMotionActions(input: {
  language: string
  styleLabel: string
  scenes: {
    narration: string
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
Locución: ${scene.narration}
Still: ${scene.imagePrompt || '—'}`
  })
  .join('\n\n')}

Responde SOLO JSON: { "actions": string[] }`

  try {
    const parsed = await chatJson<{ actions?: string[] }>({ prompt, temperature: 0.45 })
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

function fallbackMotion(scene: { narration: string; imagePrompt?: string }) {
  const beat = scene.narration.split(/[.!?]/)[0] || scene.narration
  const still = scene.imagePrompt ? ` En el cuadro: ${scene.imagePrompt}.` : ''
  return `${beat}. Los personajes caminan, gesticulan y se miran; las manos usan objetos; tela, vapor o luz de fondo se mueven.${still}`
}

export function sanitizeVisualQuery(query: string) {
  const banned =
    /\b(animation|animated|illustration|typography|infographic|whiteboard|kinetic|motion\s*graphics?|3d|render|mockup|ui|text overlay|savings chart)\b/gi
  const cleaned = query.replace(banned, ' ').replace(/[^\w\s,-]/g, ' ').replace(/\s+/g, ' ').trim()
  return cleaned || 'people working city street'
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
