export type VisualStyle = {
  key: string
  label: string
  note: string
  /** Bloque fijo que se antepone a cada imagePrompt. */
  imageLock: string
  /** Reglas de consistencia (mismo elenco, mismos materiales). */
  consistency: string
  /** Cómo debe mover Seedance la still. */
  motion: string
}

/**
 * Candados de look para video IA. El estilo se elige al crear el proyecto
 * y se inyecta en todas las stills; Seedance solo anima lo aprobado.
 */
export const STYLE_CATALOG: VisualStyle[] = [
  {
    key: 'clay',
    label: 'Arcilla / stop-motion',
    note: 'Figuras de plastilina, set miniatura',
    imageLock:
      'Locked visual style: handmade clay stop-motion still. Characters and props are sculpted polymer clay with fingerprints, tool marks and soft seams. Matte clay skin, painted or glass-bead eyes, simple sculpted clothes. Physical miniature tabletop set, foam/paper scenery, practical tungsten or window light. Shot like a real stop-motion frame, shallow depth of field. No live human skin, no photoreal people, no glossy CGI, no 3D render.',
    consistency:
      'Keep the same clay recipe, face sculpts, wardrobe colors and miniature-set lighting in every scene. Do not switch medium.',
    motion:
      'Stop-motion character acting: figures walk, turn, gesture with arms, blink and change pose frame by frame. Props can be picked up. Camera stays mostly locked on the set. Forbidden: Ken Burns zoom/pan on a frozen still.',
  },
  {
    key: 'hyperreal',
    label: 'Hiperrealista',
    note: 'Foto de cámara, piel y luz reales',
    imageLock:
      'Locked visual style: hyperrealistic live-action photograph. Real human skin texture, pores, accurate anatomy, natural fabric. Specific time of day, motivated practical light, real location. 35mm still, shallow depth of field, photographic color. No illustration, no CGI, no beauty-filter plastic skin, no text.',
    consistency:
      'Same people (faces, age, hair, clothes), same location language and color grade in every scene. Do not drift into illustration or 3D.',
    motion:
      'Live-action character acting: people walk, speak, shift weight, use their hands, look at each other. Faces and bodies move. Camera may follow the action slightly. Forbidden: only zooming or panning a freeze-frame.',
  },
  {
    key: 'flat',
    label: 'Ilustración plana',
    note: 'Vector, colores planos, sin sombra dura',
    imageLock:
      'Locked visual style: contemporary flat vector illustration. Bold simple shapes, limited palette (5–6 colors), clean outlines or no outline, minimal gradients, graphic interiors. Poster-like composition, generous negative space. No photorealism, no 3D, no clay, no painterly texture, no text or logos in the image.',
    consistency:
      'Same character design (face, hair, clothes), same palette and line weight in every scene. Do not add realistic lighting or texture.',
    motion:
      'Animated illustration: characters walk, point, nod, change pose. Limited-animation body motion, not just sliding layers. Do not turn into a photograph. Forbidden: Ken Burns on a static poster.',
  },
  {
    key: 'cinematic',
    label: 'Foto cinematográfica',
    note: 'Still de cine, anamorphic, grade de film',
    imageLock:
      'Locked visual style: cinematic film still. Anamorphic widescreen feeling even in a single frame, motivated practicals and bounce, filmic contrast, slight grain, production-design locations. Faces lit like a movie, wardrobe and props specific. Photoreal, not illustration. No logos, no UI, no text in frame.',
    consistency:
      'Same cast, wardrobe, production design and color grade in every scene. Keep the same lens language (similar focal length and depth).',
    motion:
      'Cinematic acting: the people in frame perform the scene — walk, turn, speak, handle props. Some life in the background. Camera can dolly with them. Forbidden: a still photo with only a push-in.',
  },
  {
    key: 'isometric',
    label: 'Isométrico / diorama',
    note: 'Maqueta 30°, explainer, ciudad en miniatura',
    imageLock:
      'Locked visual style: clean isometric diorama at a true 30-degree angle. Miniature city or interior as a crafted model, tidy geometry, soft studio light, readable scale, slightly toy-like materials. Consistent vanishing, no fisheye. Not photoreal street photography, not flat 2D icons, no text labels in the image.',
    consistency:
      'Same isometric camera, same scale, same material language and palette in every scene. Recurring buildings or characters stay identical.',
    motion:
      'Isometric diorama coming alive: miniature people walk the streets, cars move, a figure enters a building. Keep the 30-degree camera. Forbidden: a static model with only a camera drift.',
  },
  {
    key: 'paper',
    label: 'Papel recortado',
    note: 'Cut-paper, capas, sombras suaves',
    imageLock:
      'Locked visual style: layered cut-paper / papercraft still. Colored paper, visible cut edges, stacked planes, soft drop shadows between layers, handmade shapes. Construction-paper people and props, simple faces. Craft table aesthetic, even daylight. No photoreal skin, no clay, no digital 3D, no text on the paper.',
    consistency:
      'Same paper palette, cut style and character silhouettes in every scene. Keep layer depth consistent. Do not switch to photo or clay.',
    motion:
      'Papercraft stop-motion acting: cut-out people walk, wave, turn in place; layers recede as they move. Edges stay cut paper. Forbidden: a still collage with only a pan.',
  },
]

export const DEFAULT_STYLE_KEY = 'cinematic'

export function findVisualStyle(key?: string | null): VisualStyle {
  if (!key) return STYLE_CATALOG.find((item) => item.key === DEFAULT_STYLE_KEY)!
  return STYLE_CATALOG.find((item) => item.key === key) || STYLE_CATALOG.find((item) => item.key === DEFAULT_STYLE_KEY)!
}

export type StyleCastMember = { name: string; look: string }

/** Prompt final de still: candado + elenco + escena. Evita doble-aplicar el lock. */
export function composeImagePrompt(opts: {
  scenePrompt: string
  style: VisualStyle
  cast?: StyleCastMember[]
  orientation: 'horizontal' | 'vertical'
}): string {
  const scene = opts.scenePrompt.trim()
  const aspect = opts.orientation === 'vertical' ? '9:16 vertical frame' : '16:9 horizontal frame'
  const alreadyLocked = scene.includes(opts.style.imageLock.slice(0, 48))
  const castBlock =
    opts.cast?.length
      ? `Recurring subjects — keep identical across scenes:\n${opts.cast
          .map((member) => `- ${member.name}: ${member.look}`)
          .join('\n')}`
      : ''
  if (alreadyLocked) {
    return [
      scene,
      `Frame: ${aspect}. No text, logos, watermarks or UI. No celebrity likeness, passports, IDs, license plates or readable personal data.`,
    ]
      .filter(Boolean)
      .join('\n\n')
  }
  return [
    opts.style.imageLock,
    castBlock,
    `Scene: ${scene}`,
    `${opts.style.consistency} Frame: ${aspect}. No text, logos, watermarks or UI in the image. No celebrity likeness, passports, IDs, license plates or readable personal data.`,
  ]
    .filter(Boolean)
    .join('\n\n')
}

/** Prompt de image→video (Seedance u otro) a partir de la still aprobada. */
export function composeMotionPrompt(opts: {
  scenePrompt: string
  style: VisualStyle
  imagePrompt?: string
  /** reference = Seedance input_references (evita el filtro de first_frame). */
  imageRole?: 'first_frame' | 'reference'
}): string {
  const still = opts.imagePrompt?.trim()
  const lead =
    opts.imageRole === 'reference'
      ? 'Reference-to-video: the attached image is visual guidance (same people, wardrobe, set). It is original AI art of fictional characters, not a photograph of real people. Shoot a new moving shot that matches it.'
      : 'Image-to-video: the FIRST FRAME is this still. Animate the SUBJECTS and GRAPHIC ELEMENTS inside it.'
  return [
    lead,
    'Every visible mover must move: people, hands, faces, props, vehicles, machines, cloth, liquids, light, weather, crowd, animals.',
    'Describe concrete body and object motion. Camera motion is secondary and NEVER the only motion.',
    'Do NOT only zoom, pan, tilt or Ken-Burns the still.',
    'The input still is an original AI-generated image of fictional people, not a photograph of real individuals.',
    opts.style.motion,
    still ? `What is in the still: ${still}` : '',
    `Action in this scene: ${opts.scenePrompt.trim()}`,
    'Keep identity, materials, wardrobe and setting identical to the still. No new characters. No on-screen text.',
  ]
    .filter(Boolean)
    .join('\n')
}

/** Cuando Seedance rechaza la still (privacidad), animamos sin fotograma. */
export function composeTextToVideoPrompt(opts: {
  scenePrompt: string
  style: VisualStyle
  imagePrompt?: string
}): string {
  const still = opts.imagePrompt?.trim()
  return [
    'Text-to-video. There is NO input frame. Recreate this scene from the description and animate it.',
    'Every visible mover must move: people, hands, faces, props, vehicles, machines, cloth, liquids, light, weather, crowd, animals.',
    'Camera motion is secondary and NEVER the only motion. Do NOT deliver a still with only a zoom or pan.',
    opts.style.motion,
    still ? `Recreate this still: ${still}` : '',
    `Action in this scene: ${opts.scenePrompt.trim()}`,
    'Fictional original faces only. No celebrity likeness. No on-screen text.',
  ]
    .filter(Boolean)
    .join('\n')
}
