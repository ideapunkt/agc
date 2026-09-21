'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  DEFAULT_MUSIC_KEY,
  MUSIC_CATALOG,
  MUSIC_MOODS,
  findMusic,
  type MusicMood,
} from '@agc/shared/client'

export function MusicPicker({
  defaultKey,
  name = 'music',
}: {
  defaultKey?: string
  name?: string
}) {
  const initial = findMusic(defaultKey || DEFAULT_MUSIC_KEY).key
  const [key, setKey] = useState(initial)
  const [mood, setMood] = useState<MusicMood | 'all'>('all')
  const [query, setQuery] = useState('')
  const [playing, setPlaying] = useState<string | null>(null)
  const [failed, setFailed] = useState<string | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  const selected = findMusic(key)
  const tracks = useMemo(() => {
    const q = query.trim().toLowerCase()
    return MUSIC_CATALOG.filter((track) => {
      if (track.key === 'none') return !q
      if (mood !== 'all' && track.mood !== mood) return false
      if (!q) return true
      return [track.label, track.title, track.artist, track.note]
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [mood, query])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const onEnded = () => setPlaying(null)
    const onError = () => {
      setPlaying(null)
      const current = audio.getAttribute('data-key')
      if (current) setFailed(current)
    }
    audio.addEventListener('ended', onEnded)
    audio.addEventListener('error', onError)
    return () => {
      audio.pause()
      audio.removeEventListener('ended', onEnded)
      audio.removeEventListener('error', onError)
    }
  }, [])

  function choose(next: string) {
    setKey(next)
    if (next === 'none') {
      audioRef.current?.pause()
      setPlaying(null)
    }
  }

  async function togglePreview(trackKey: string, previewUrl: string) {
    const audio = audioRef.current
    if (!audio || !previewUrl) return
    if (playing === trackKey) {
      audio.pause()
      setPlaying(null)
      return
    }
    setFailed(null)
    audio.pause()
    audio.setAttribute('data-key', trackKey)
    audio.src = previewUrl
    try {
      await audio.play()
      setPlaying(trackKey)
      setKey(trackKey)
    } catch {
      setPlaying(null)
      setFailed(trackKey)
    }
  }

  return (
    <div className="sm:col-span-2 lg:col-span-3">
      <audio ref={audioRef} preload="none" className="sr-only" />
      <input type="hidden" name={name} value={key} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="block min-w-0 flex-1">
          <span className="font-mono text-xs text-muted">Música de fondo</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Buscar por mood, título o artista"
            className="mt-2 w-full border border-line bg-bg px-3 py-2"
          />
        </label>
        <p className="font-mono text-xs text-muted">
          {selected.key === 'none'
            ? 'Sin cama musical'
            : `${selected.label} · ${selected.note}`}
        </p>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {MUSIC_MOODS.map((item) => {
          const active = mood === item.key
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setMood(item.key)}
              className={`border px-3 py-1.5 font-mono text-xs transition-[border-color,background-color,transform] duration-150 ease-out active:scale-[0.97] ${
                active
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-line text-muted hover:border-muted'
              }`}
            >
              {item.label}
            </button>
          )
        })}
      </div>

      <div className="mt-3 max-h-80 overflow-y-auto border border-line">
        {tracks.length ? (
          <ul>
            {tracks.map((track) => {
              const active = track.key === key
              const isPlaying = playing === track.key
              const canPlay = Boolean(track.previewUrl)
              return (
                <li key={track.key} className="border-b border-line last:border-b-0">
                  <div
                    className={`flex items-center gap-3 px-3 py-2.5 ${
                      active ? 'bg-primary/10' : 'bg-bg hover:bg-surface'
                    }`}
                  >
                    {canPlay ? (
                      <button
                        type="button"
                        onClick={() => togglePreview(track.key, track.previewUrl)}
                        aria-label={isPlaying ? `Pausar ${track.label}` : `Escuchar ${track.label}`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center border border-line bg-surface font-mono text-xs text-ink transition-transform duration-150 ease-out active:scale-95"
                      >
                        {isPlaying ? '❚❚' : '▶'}
                      </button>
                    ) : (
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center font-mono text-xs text-muted">
                        —
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => choose(track.key)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <span className="block text-sm font-semibold">{track.label}</span>
                      <span className="mt-0.5 block truncate text-xs text-muted">
                        {track.key === 'none' ? 'Solo voz' : track.note}
                      </span>
                      {failed === track.key ? (
                        <span className="mt-1 block text-xs text-primary">
                          No se pudo reproducir el preview.
                        </span>
                      ) : null}
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="px-3 py-6 text-sm text-muted">Ninguna pista calza esa búsqueda.</p>
        )}
      </div>
      <p className="mt-2 text-xs text-muted">
        Pixabay Content License y Kevin MacLeod CC BY 4.0. El preview no baja el volumen de
        producción: la cama queda por debajo de la voz.
      </p>
    </div>
  )
}
