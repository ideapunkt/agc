'use client'

import { Player } from '@remotion/player'
import { NewsVideo } from '@agc/remotion/src/compositions/NewsVideo'
import { findVideoLook, remotionLookProps } from '@agc/shared/client'

const FPS = 24
const FRAMES = 96

/**
 * Vista previa viva de una escena gráfica con el look elegido: el mismo componente Remotion que usa el
 * render, con el texto que se está editando. Sin voz ni música; las fotos de fondo no se ven (no están
 * en la web), y el tono/blend de la foto se puede ver en la galería.
 */
export default function ScenePreview({
  look,
  type,
  label,
  data,
  vertical = true,
}: {
  look?: string
  type: string
  label: string
  data: Record<string, unknown>
  vertical?: boolean
}) {
  const resolved = findVideoLook(look)
  // Sin foto no hay medios que cargar: se quita `bg` para que la escena se dibuje solo con el look.
  const { bg: _bg, blend: _blend, ...sceneData } = data
  const props = {
    title: '',
    sourceDomain: '',
    orientation: vertical ? ('vertical' as const) : ('horizontal' as const),
    bumper: 'none' as const,
    showCaptions: false,
    videoLook: remotionLookProps(resolved),
    scenes: [
      {
        audioSrc: '',
        durationInFrames: FRAMES,
        onScreenTitle: '',
        captions: [],
        type,
        label,
        data: sceneData,
      },
    ],
  }
  return (
    <Player
      component={NewsVideo}
      inputProps={props as never}
      durationInFrames={FRAMES}
      compositionWidth={vertical ? 1080 : 1920}
      compositionHeight={vertical ? 1920 : 1080}
      fps={FPS}
      loop
      autoPlay
      controls
      style={{ width: vertical ? 180 : 320, aspectRatio: vertical ? '9 / 16' : '16 / 9' }}
    />
  )
}
