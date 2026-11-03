import React from 'react'
import { Composition } from 'remotion'
import { VIDEO_FPS, VIDEO_SIZE } from './config'
import { NewsVideo, videoDurationFrames, type NewsVideoProps } from './compositions/NewsVideo'
import { OverlayVideo } from './compositions/OverlayVideo'
import { PostCard, type PostCardProps } from './compositions/PostCard'

const preview: NewsVideoProps = {
  title: 'Titular de ejemplo',
  sourceDomain: '',
  orientation: 'horizontal',
  videoLook: {
    key: 'news',
    transition: 'cut',
    titleStyle: 'lower-third',
    sceneTitles: true,
    accent: '#c45c26',
  },
  scenes: [
    {
      videoSrc: 'https://remotion.media/video.mp4',
      audioSrc: '',
      durationInFrames: 72,
      onScreenTitle: 'Apertura',
      captions: [{ text: 'Ejemplo de locución', startFrame: 0, endFrame: 64 }],
    },
  ],
}

const postPreview: PostCardProps = {
  headline: 'Tres razones para mudarte a la costa',
  body: 'Carrusel de ejemplo con cuerpo corto para probar la tipografía.',
  brandName: 'agc',
  kicker: '1 / 5',
  width: 1080,
  height: 1350,
  layout: 'editorial',
  palette: 'ink',
}

function totalFrames(props: NewsVideoProps) {
  return videoDurationFrames(props)
}

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="AgcHorizontal"
        component={NewsVideo}
        durationInFrames={totalFrames({ ...preview, orientation: 'horizontal' })}
        fps={VIDEO_FPS}
        width={VIDEO_SIZE.horizontal.width}
        height={VIDEO_SIZE.horizontal.height}
        defaultProps={{ ...preview, orientation: 'horizontal' }}
        calculateMetadata={({ props }) => ({
          durationInFrames: totalFrames(props),
          fps: VIDEO_FPS,
          ...VIDEO_SIZE.horizontal,
        })}
      />
      <Composition
        id="AgcVertical"
        component={NewsVideo}
        durationInFrames={totalFrames({ ...preview, orientation: 'vertical' })}
        fps={VIDEO_FPS}
        width={VIDEO_SIZE.vertical.width}
        height={VIDEO_SIZE.vertical.height}
        defaultProps={{ ...preview, orientation: 'vertical' }}
        calculateMetadata={({ props }) => ({
          durationInFrames: totalFrames(props),
          fps: VIDEO_FPS,
          ...VIDEO_SIZE.vertical,
        })}
      />
      {(['horizontal', 'vertical'] as const).map((orientation) => (
        <Composition
          key={orientation}
          id={orientation === 'vertical' ? 'AgcOverlaysVertical' : 'AgcOverlaysHorizontal'}
          component={OverlayVideo}
          durationInFrames={120}
          fps={VIDEO_FPS}
          width={VIDEO_SIZE[orientation].width}
          height={VIDEO_SIZE[orientation].height}
          defaultProps={{ orientation, durationInFrames: 120, overlays: [] }}
          calculateMetadata={({ props }) => ({
            durationInFrames: Math.max(1, props.durationInFrames),
            fps: VIDEO_FPS,
            ...VIDEO_SIZE[orientation],
          })}
        />
      ))}
      <Composition
        id="AgcPost"
        component={PostCard}
        durationInFrames={1}
        fps={VIDEO_FPS}
        width={postPreview.width}
        height={postPreview.height}
        defaultProps={postPreview}
        calculateMetadata={({ props }) => ({
          durationInFrames: 1,
          fps: VIDEO_FPS,
          width: Math.round(props.width),
          height: Math.round(props.height),
        })}
      />
    </>
  )
}
