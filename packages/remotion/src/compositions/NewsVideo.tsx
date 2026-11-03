import React from 'react'
import { AbsoluteFill, Audio, Sequence, interpolate } from 'remotion'
import { BumperCard } from '../layers/BumperCard'
import { SceneLayer } from '../layers/SceneLayer'
import { ContactStrip, CornerLogo } from '../layers/Overlays'
import { TitleCard } from '../layers/TitleCard'
import { INTRO_FRAMES, OUTRO_FRAMES, bumperExtra, resolveLook } from '../look'
import { fontStack } from '../fonts'
import { setMotionPreset } from '../motion'
import { transitionOverlapFrames, isOverlapTransition, pairTransition } from '../transitions'
import type { NewsVideoProps } from '../types'
import { mediaSrc } from '../util'
import { isContentScene } from '../scenes/ContentScenes'

export type { CaptionCue, NewsVideoProps, SceneProps, VideoLookProps } from '../types'
export { transitionOverlapFrames } from '../transitions'

export function videoDurationFrames(props: Pick<NewsVideoProps, 'scenes' | 'bumper' | 'videoLook'>) {
  const scenes = props.scenes.reduce((sum, scene) => sum + scene.durationInFrames, 0)
  return Math.max(1, scenes + bumperExtra(props.bumper))
}

export const NewsVideo: React.FC<NewsVideoProps> = ({
  title,
  sourceDomain,
  orientation,
  brandName,
  logoSrc,
  contactUrl,
  contactPhone,
  bumper: bumperRaw,
  bumperLook,
  videoLook,
  showCaptions = true,
  captionLook,
  musicSrc,
  musicVolume,
  musicCredit,
  musicLicense,
  scenes,
}) => {
  const look = resolveLook(videoLook)
  // Antes de montar las escenas: los resortes de entrada leen el preset del look.
  setMotionPreset(look.motion)
  const vertical = orientation === 'vertical'
  const bumper = bumperRaw === 'in_out' || bumperRaw === 'out' ? bumperRaw : 'none'
  const hasIntro = bumper === 'in_out'
  const hasOutro = bumper === 'in_out' || bumper === 'out'
  const fadeFrames = transitionOverlapFrames(look)
  let cursor = hasIntro ? INTRO_FRAMES : 0
  const contentStart = cursor
  const lightOnly =
    look.surface.tone === 'light' && scenes.every((s) => isContentScene(s) && !s.videoSrc && !s.imageSrc)
  const contentFrames = scenes.reduce((sum, scene) => sum + scene.durationInFrames, 0)

  return (
    <AbsoluteFill style={{ backgroundColor: '#0c0c0c' }}>
      {hasIntro ? (
        <Sequence from={0} durationInFrames={INTRO_FRAMES}>
          <BumperCard
            kind="in"
            vertical={vertical}
            brandName={brandName || 'agc'}
            logoSrc={logoSrc}
            contactUrl={contactUrl}
            contactPhone={contactPhone}
            bumperLook={bumperLook}
            accent={look.accent}
          />
        </Sequence>
      ) : null}
      {scenes.map((scene, index) => {
        const from = cursor
        cursor += scene.durationInFrames
        const prev = index > 0 ? scenes[index - 1] : undefined
        const kind = pairTransition(look, index, { prev: prev?.type, next: scene.type })
        const overlap =
          prev && isOverlapTransition(kind)
            ? Math.min(fadeFrames, prev.durationInFrames, Math.floor(scene.durationInFrames / 2))
            : 0
        return (
          <React.Fragment key={index}>
            {prev && overlap > 0 ? (
              <Sequence from={from} durationInFrames={overlap}>
                <SceneLayer
                  scene={prev}
                  vertical={vertical}
                  index={index - 1}
                  look={look}
                  fadeFrames={fadeFrames}
                  showCaptions={false}
                  tailFrames={overlap}
                  transition={kind}
                />
              </Sequence>
            ) : null}
            <Sequence from={from} durationInFrames={scene.durationInFrames}>
              <SceneLayer
                scene={scene}
                vertical={vertical}
                index={index}
                look={look}
                fadeFrames={fadeFrames}
                enterFrames={overlap}
                transition={kind}
                showCaptions={showCaptions}
                captionLook={captionLook}
              />
            </Sequence>
          </React.Fragment>
        )
      })}
      {hasOutro ? (
        <Sequence from={cursor} durationInFrames={OUTRO_FRAMES}>
          <BumperCard
            kind="out"
            vertical={vertical}
            brandName={brandName || 'agc'}
            logoSrc={logoSrc}
            contactUrl={contactUrl}
            contactPhone={contactPhone}
            musicCredit={look.musicCredit ? musicCredit : undefined}
            musicLicense={look.musicCredit ? musicLicense : undefined}
            bumperLook={bumperLook}
            accent={look.accent}
          />
        </Sequence>
      ) : null}
      {musicSrc ? (
        <Audio
          src={mediaSrc(musicSrc)}
          loop
          volume={(frame) => {
            const base = musicVolume ?? 0.16
            const outroFrom = contentStart + contentFrames
            const ducked = frame >= contentStart && frame < outroFrom ? base * look.ducking : base
            if (!hasOutro || frame < outroFrom) return ducked
            const lift = interpolate(frame, [outroFrom, outroFrom + 10], [ducked, Math.min(0.28, base * 1.4)], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            })
            const fade = interpolate(
              frame,
              [outroFrom + OUTRO_FRAMES - 18, outroFrom + OUTRO_FRAMES],
              [1, 0],
              { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
            )
            return lift * fade
          }}
        />
      ) : null}
      <Sequence from={contentStart} durationInFrames={Math.max(1, contentFrames)}>
        <TitleCard
          title={title}
          sourceDomain={sourceDomain}
          vertical={vertical}
          brandName={brandName || 'agc'}
          accent={look.accent}
          style={look.titleStyle}
          ink={lightOnly ? look.surface.ink : undefined}
          font={look.surface.display && look.surface.display !== 'sans' ? fontStack(look.surface.display) : undefined}
        />
        {logoSrc ? <CornerLogo logoSrc={logoSrc} vertical={vertical} opacity={look.logoOpacity} /> : null}
        {look.contactStrip && (contactUrl || contactPhone) ? (
          <ContactStrip url={contactUrl} phone={contactPhone} vertical={vertical} />
        ) : null}
      </Sequence>
    </AbsoluteFill>
  )
}
