'use client'

import { useEffect, useState } from 'react'

/** Vista previa de una escena: imagen final y, al pasar el ratón o enfocar, recorre los fotogramas de su animación. */
export function GalleryPreview({ base, frames, alt, horizontal = false }: { base: string; frames: number; alt: string; horizontal?: boolean }) {
  const [playing, setPlaying] = useState(false)
  const [step, setStep] = useState(0)
  // Los fotogramas intermedios son `<base>-1.jpg`…`<base>-N.jpg`; el último paso es la imagen final.
  const total = frames + 1

  useEffect(() => {
    if (!playing || frames < 1) return
    for (let n = 1; n <= frames; n++) new Image().src = `${base}-${n}.jpg`
    setStep(0)
    const id = setInterval(() => setStep((s) => (s + 1) % (total + 1)), 280)
    return () => clearInterval(id)
  }, [playing, frames, total, base])

  const shown = playing && frames > 0 && step < frames ? `${base}-${step + 1}.jpg` : `${base}.jpg`
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={shown}
      alt={alt}
      loading="lazy"
      width={horizontal ? 320 : 180}
      height={horizontal ? 180 : 320}
      tabIndex={0}
      onMouseEnter={() => setPlaying(true)}
      onMouseLeave={() => setPlaying(false)}
      onFocus={() => setPlaying(true)}
      onBlur={() => setPlaying(false)}
      className={`${horizontal ? 'aspect-video' : 'aspect-[9/16]'} w-full border border-line bg-surface object-cover`}
    />
  )
}
