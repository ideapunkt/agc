'use client'

import { useMemo } from 'react'
import { Player } from '@remotion/player'
import { OverlayVideo } from '@agc/remotion/src/compositions/OverlayVideo'
import {
  findVideoLook,
  normalizeOverlays,
  overlaysToFrames,
  remotionLookProps,
  segmentsToFrames,
  wordsToCues,
  type RecordingDraft,
} from '@agc/shared/client'

const FPS = 24

/**
 * Vista previa de la grabación con los gráficos, los modos y los subtítulos que se están editando: el
 * mismo `OverlayVideo` del render, sobre el archivo subido. Se actualiza al editar.
 */
export default function RecordingPreview({
  draft,
  look,
  vertical,
  videoSrc,
}: {
  draft: Pick<RecordingDraft, 'durationSec' | 'uploadId' | 'words' | 'overlays' | 'segments'>
  look?: string
  vertical: boolean
  /** Por defecto, el archivo subido; sirve para probar con otro. */
  videoSrc?: string
}) {
  const props = useMemo(
    () => ({
      orientation: vertical ? ('vertical' as const) : ('horizontal' as const),
      videoSrc: videoSrc || `/api/uploads/${draft.uploadId}/file`,
      durationInFrames: Math.max(1, Math.round(draft.durationSec * FPS)),
      overlays: overlaysToFrames(normalizeOverlays(draft.overlays, draft.durationSec), FPS),
      segments: segmentsToFrames(draft.segments, FPS),
      videoLook: remotionLookProps(findVideoLook(look)),
      captions: wordsToCues(draft.words, FPS),
    }),
    [videoSrc, draft.durationSec, draft.uploadId, draft.words, draft.overlays, draft.segments, look, vertical],
  )
  return (
    <Player
      component={OverlayVideo}
      inputProps={props as never}
      durationInFrames={props.durationInFrames}
      compositionWidth={vertical ? 1080 : 1920}
      compositionHeight={vertical ? 1920 : 1080}
      fps={FPS}
      controls
      acknowledgeRemotionLicense
      style={{ width: vertical ? 220 : 400, aspectRatio: vertical ? '9 / 16' : '16 / 9' }}
    />
  )
}
