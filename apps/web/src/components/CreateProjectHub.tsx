'use client'

import { LocationPicker } from '@/components/LocationPicker'
import { useState } from 'react'
import {
  DEFAULT_DURATION_SEC,
  DEFAULT_VIDEO_LOOK_KEY,
  DEFAULT_VISUAL_MODE,
  estimateVisualMode,
  isMotionVisualMode,
  IMPLEMENTED_VISUAL_MODES,
  VIDEO_LOOK_CATALOG,
  VISUAL_MODE_CATALOG,
  DURATION_PRESETS,
  MAX_SOCIAL_SLIDES,
  findVideoLook,
  scenePlan,
  type BumperLook,
  type VideoLookKey,
  type VisualMode,
} from '@agc/shared/client'
import { SocialImagePicker } from '@/components/SocialImagePicker'
import { CaptionLookEditor } from '@/components/CaptionLookEditor'
import { BumperLookEditor } from '@/components/BumperLookEditor'
import { VideoLookEditor } from '@/components/VideoLookEditor'
import { MusicPicker } from '@/components/MusicPicker'

export type HubOption = { key: string; label: string; note?: string }
export type HubLogo = { id: string; key: string; label: string }

export type HubCatalog = {
  logos: HubLogo[]
  voices: HubOption[]
  defaultVoice: string
  music: HubOption[]
  defaultMusic: string
  imageModels: HubOption[]
  defaultImageModel: string
  videoModels: HubOption[]
  defaultVideoModel: string
  visualStyles: HubOption[]
  defaultVisualStyle: string
  formats: HubOption[]
  socialLayouts: HubOption[]
  copyVoices: HubOption[]
  avatars: { id: string; name: string; person: string }[]
  customLooks: { id: string; name: string }[]
  defaultContactUrl: string
  defaultContactPhone: string
  brandName: string
  defaultBumperLook: BumperLook
}

const TABS = [
  { id: 'stock', label: 'Video con stock', note: 'prompt → clips reales' },
  { id: 'presenter', label: 'Presentador + stock', note: 'avatar hablando · clips reales' },
  { id: 'ai', label: 'Video con IA', note: 'prompt → imágenes generadas' },
  { id: 'real_estate', label: 'Real estate', note: 'vos curás las fotos · recorrido' },
  { id: 'social', label: 'Post para redes', note: 'placa o carrusel' },
  { id: 'recording', label: 'Mi grabación', note: 'subes tu video · gráficos y subtítulos' },
] as const

type TabId = (typeof TABS)[number]['id']

/** Bloque numerado de un formulario de creación: agrupa campos que van juntos. */
function FormSection({
  step,
  title,
  hint,
  children,
}: {
  step: number
  title: string
  hint?: string
  children: React.ReactNode
}) {
  return (
    <section className="border-t border-line pt-6">
      <h3 className="flex items-baseline gap-3 text-base font-semibold">
        <span className="font-mono text-xs text-accent">{String(step).padStart(2, '0')}</span>
        {title}
      </h3>
      {hint ? <p className="mt-1 max-w-2xl text-xs text-muted">{hint}</p> : null}
      <div className="mt-4 space-y-5">{children}</div>
    </section>
  )
}

/** Lo opcional queda plegado: los campos siguen en el formulario aunque no se abra. */
function Customize({ children }: { children: React.ReactNode }) {
  return (
    <details className="border-t border-line pt-6">
      <summary className="cursor-pointer font-mono text-sm text-accent">
        Personalizar cortinillas y subtítulos (opcional)
      </summary>
      <div className="mt-5 space-y-5">{children}</div>
    </details>
  )
}

/** Barra de envío: separa la acción final del formulario. */
function SubmitBar({ children }: { children: React.ReactNode }) {
  return <div className="border-t border-line pt-6">{children}</div>
}

const fieldClass = 'mt-2 w-full border border-line bg-bg px-3 py-2'
const labelClass = 'font-mono text-xs text-muted'
const submitClass = 'bg-primary px-5 py-3 text-sm font-semibold text-white'

export function CreateProjectHub({ catalog }: { catalog: HubCatalog }) {
  const [tab, setTab] = useState<TabId>('stock')

  return (
    <section className="mt-10 border border-line bg-surface p-6">
      <h2 className="text-xl font-semibold">Nuevo proyecto</h2>
      <p className="mt-2 max-w-2xl text-sm text-muted">
        Auto genera de punta a punta. Guiado se detiene en cada etapa (guión, clips, movimiento,
        elenco de fotos, locución, placas) para que revises antes de gastar voz y render. Un
        proyecto listo se puede reabrir y volver a cualquier etapa. El logo y la música son por
        proyecto.
      </p>

      <div className="mt-6 flex flex-wrap gap-2">
        {TABS.map((item) => {
          const active = item.id === tab
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`border px-3 py-2 text-left font-mono text-xs ${
                active
                  ? 'border-primary bg-primary/10 text-primary'
                  : 'border-line text-muted hover:border-muted'
              }`}
            >
              {item.label}
              <span className="mt-0.5 block text-[10px] opacity-70">{item.note}</span>
            </button>
          )
        })}
      </div>

      <div className="mt-6">
        {tab === 'stock' ? <StockForm catalog={catalog} /> : null}
        {tab === 'presenter' ? <PresenterForm catalog={catalog} /> : null}
        {tab === 'ai' ? <AiForm catalog={catalog} /> : null}
        {tab === 'real_estate' ? <RealEstateForm catalog={catalog} /> : null}
        {tab === 'social' ? <SocialForm catalog={catalog} /> : null}
        {tab === 'recording' ? <RecordingForm /> : null}
      </div>
    </section>
  )
}

function ModeField({ defaultValue = 'guided' }: { defaultValue?: string }) {
  return (
    <label className="block">
      <span className={labelClass}>Modo</span>
      <select
        name="mode"
        defaultValue={defaultValue}
        className={fieldClass}
      >
        <option value="guided">Guiado (revisar etapas)</option>
        <option value="auto">Auto (sin pausas)</option>
      </select>
    </label>
  )
}

function VisualModeField({
  value,
  onChange,
  durationSec,
  sceneCount,
}: {
  value: VisualMode
  onChange: (value: VisualMode) => void
  durationSec: number
  sceneCount: number
}) {
  const estimate = estimateVisualMode(value, durationSec, sceneCount)
  const modes = VISUAL_MODE_CATALOG.filter((mode) => IMPLEMENTED_VISUAL_MODES.includes(mode.key))
  const current = modes.find((mode) => mode.key === value)
  return (
    <label className="block">
      <span className={labelClass}>Tipo de video</span>
      <select
        name="visualMode"
        value={value}
        onChange={(event) => onChange(event.target.value as VisualMode)}
        className={fieldClass}
      >
        {modes.map((mode) => (
          <option key={mode.key} value={mode.key}>
            {mode.label}
          </option>
        ))}
      </select>
      {current ? <span className="mt-1 block text-xs text-muted">{current.note}</span> : null}
      <span className="mt-1 block font-mono text-xs text-muted">
        ~{estimate.voiceChars.toLocaleString('es-ES')} caracteres de voz · render ≈ {estimate.renderMinutes} min
        {estimate.stockClips ? ` · ${estimate.stockClips[0]}–${estimate.stockClips[1]} clips de stock` : ''}
        {estimate.aiImages ? ` · hasta ${estimate.aiImages} imágenes de IA` : ''}
      </span>
    </label>
  )
}

function OrientationField({
  value,
  onChange,
}: {
  value: 'horizontal' | 'vertical'
  onChange: (value: 'horizontal' | 'vertical') => void
}) {
  return (
    <label className="block">
      <span className={labelClass}>Formato</span>
      <select
        name="orientation"
        value={value}
        onChange={(event) => onChange(event.target.value as 'horizontal' | 'vertical')}
        className={fieldClass}
      >
        <option value="vertical">Vertical 9:16</option>
        <option value="horizontal">Horizontal 16:9</option>
      </select>
    </label>
  )
}

function DurationField({
  defaultSec = DEFAULT_DURATION_SEC,
  value,
  onChange,
  hint,
}: {
  defaultSec?: number
  value?: number
  onChange?: (sec: number) => void
  hint?: string
}) {
  const selected = value ?? defaultSec
  return (
    <label className="block">
      <span className={labelClass}>Duración</span>
      {onChange ? (
        <select
          name="duration_sec"
          value={String(selected)}
          onChange={(event) => onChange(Number(event.target.value))}
          className={fieldClass}
        >
          {DURATION_PRESETS.map((row) => (
            <option key={row.sec} value={row.sec}>
              {row.label}
            </option>
          ))}
        </select>
      ) : (
        <select name="duration_sec" defaultValue={String(defaultSec)} className={fieldClass}>
          {DURATION_PRESETS.map((row) => (
            <option key={row.sec} value={row.sec}>
              {row.label}
            </option>
          ))}
        </select>
      )}
      <span className="mt-1 block text-xs text-muted">
        {hint ||
          'El clip manda: 10 s por toma si el modelo lo permite (Veo 8 s). La locución se recorta para caber.'}
      </span>
    </label>
  )
}

function LanguageField() {
  return (
    <label className="block">
      <span className={labelClass}>Idioma</span>
      <select name="language" defaultValue="es" className={fieldClass}>
        <option value="es">Español</option>
        <option value="en">English</option>
        <option value="pt">Português</option>
        <option value="de">Deutsch</option>
      </select>
    </label>
  )
}

function VoiceField({ catalog }: { catalog: HubCatalog }) {
  return (
    <label className="block">
      <span className={labelClass}>Voz</span>
      <select name="voice" defaultValue={catalog.defaultVoice} className={fieldClass}>
        {catalog.voices.map((voice) => (
          <option key={voice.key} value={voice.key}>
            {voice.label}
            {voice.note ? ` · ${voice.note}` : ''}
          </option>
        ))}
      </select>
    </label>
  )
}

function MusicField({ catalog, defaultKey }: { catalog?: HubCatalog; defaultKey?: string }) {
  return <MusicPicker defaultKey={defaultKey || catalog?.defaultMusic} />
}

function BrandFields({
  catalog,
  includeBumper = true,
  logoKey,
  onLogoChange,
  bumper,
  onBumperChange,
}: {
  catalog: HubCatalog
  includeBumper?: boolean
  logoKey: string
  onLogoChange: (key: string) => void
  bumper?: string
  onBumperChange?: (value: string) => void
}) {
  return (
    <>
      <LogoField catalog={catalog} value={logoKey} onChange={onLogoChange} />
      <label className="block">
        <span className={labelClass}>Sitio (url)</span>
        <input
          name="contact_url"
          defaultValue={catalog.defaultContactUrl}
          maxLength={200}
          placeholder="https://tu-sitio.com"
          className={fieldClass}
        />
      </label>
      <label className="block">
        <span className={labelClass}>Teléfono</span>
        <input
          name="contact_phone"
          defaultValue={catalog.defaultContactPhone}
          maxLength={40}
          placeholder="+52 55 0000 0000"
          className={fieldClass}
        />
      </label>
      {includeBumper ? (
        <label className="block">
          <span className={labelClass}>Cortinillas</span>
          <select
            name="bumper"
            value={bumper}
            onChange={(event) => onBumperChange?.(event.target.value)}
            className={fieldClass}
          >
            <option value="none">Sin cortinillas</option>
            <option value="out">Solo salida</option>
            <option value="in_out">Entrada y salida</option>
          </select>
          <span className="mt-1 block text-xs text-muted">
            La de salida es el pack shot (logo + contacto) y los créditos de la música.
          </span>
        </label>
      ) : null}
    </>
  )
}

function LogoField({
  catalog,
  value,
  onChange,
}: {
  catalog: HubCatalog
  value: string
  onChange: (key: string) => void
}) {
  return (
    <label className="block">
      <span className={labelClass}>Logo de este proyecto</span>
      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <label
          className={`flex cursor-pointer items-center justify-center border px-2 py-3 text-center text-xs ${
            value === '' ? 'border-primary text-primary' : 'border-line text-muted'
          }`}
        >
          <input
            type="radio"
            name="logo"
            value=""
            checked={value === ''}
            onChange={() => onChange('')}
            className="sr-only"
          />
          Sin logo
        </label>
        {catalog.logos.map((logo) => {
          const active = value === logo.id
          return (
            <label
              key={logo.id}
              className={`cursor-pointer border p-2 ${active ? 'border-primary' : 'border-line'}`}
            >
              <input
                type="radio"
                name="logo"
                value={logo.id}
                checked={active}
                onChange={() => onChange(logo.id)}
                className="sr-only"
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/branding/logos/${logo.id}/file`}
                alt=""
                className="mx-auto h-14 w-full object-contain"
              />
              <span className="mt-1 block truncate text-center font-mono text-[10px] text-muted">
                {logo.label || logo.key}
              </span>
            </label>
          )
        })}
      </div>
      {catalog.logos.length === 0 ? (
        <span className="mt-1 block text-xs text-muted">Subí logos en el catálogo de arriba.</span>
      ) : null}
    </label>
  )
}

function logoFileUrl(catalog: HubCatalog, logoKey: string) {
  const logo = catalog.logos.find((item) => item.id === logoKey || item.key === logoKey)
  return logo ? `/api/branding/logos/${logo.id}/file` : undefined
}

function StockForm({ catalog }: { catalog: HubCatalog }) {
  const [orientation, setOrientation] = useState<'horizontal' | 'vertical'>('vertical')
  const [logoKey, setLogoKey] = useState('')
  const [bumper, setBumper] = useState('out')
  const [durationSec, setDurationSec] = useState(DEFAULT_DURATION_SEC)
  const [lookKey, setLookKey] = useState<VideoLookKey>(DEFAULT_VIDEO_LOOK_KEY)
  const [visualMode, setVisualMode] = useState<VisualMode>(DEFAULT_VISUAL_MODE)
  const motionOnly = isMotionVisualMode(visualMode)
  const look = findVideoLook(lookKey)
  const plan = scenePlan({ durationSec, bumper, clipSec: look.clipSec })
  return (
    <form action="/api/videos/create" method="post" encType="multipart/form-data" className="space-y-8">
      <FormSection step={1} title="Qué quieres contar">
      <label className="block">
        <span className={labelClass}>Qué querés contar</span>
        <textarea
          name="prompt"
          required
          minLength={12}
          rows={4}
          placeholder="Video para promocionar el servicio de mudanzas locales: rápido, precio fijo y seguro incluido."
          className={`${fieldClass} leading-relaxed`}
        />
        <span className="mt-1 block text-xs text-muted">
          {motionOnly
            ? 'El guión sale del prompt y todo se dibuja por código: sin clips de stock.'
            : 'El guión sale del prompt y los clips vienen de Pexels/Pixabay.'}
        </span>
      </label>

      {motionOnly ? (
        <>
        <label className="block">
          <span className={labelClass}>Imágenes propias (opcional)</span>
          <input
            type="file"
            name="files"
            multiple
            accept="image/jpeg,image/png,image/webp"
            className={`${fieldClass} font-mono text-xs`}
          />
          <span className="mt-1 block text-xs text-muted">
            Hasta 8 imágenes (logo de un producto, fotos, capturas). La IA las usa en escenas con
            imagen y texto o en una galería, solo cuando encajan con lo que cuentas.
          </span>
        </label>
        <label className="block">
          <span className={labelClass}>Imagen de referencia de estilo (opcional)</span>
          <input
            type="file"
            name="style_ref"
            accept="image/jpeg,image/png,image/webp"
            className={`${fieldClass} font-mono text-xs`}
          />
          <span className="mt-1 block text-xs text-muted">
            Una captura, un diseño o una infografía. La IA toma de ella la paleta, la tipografía y la
            forma de las tarjetas y lo aplica a este video (sustituye al look elegido abajo).
          </span>
        </label>
        <label className="block">
          <span className={labelClass}>Guardar ese estilo como (opcional)</span>
          <input
            type="text"
            name="save_look_as"
            maxLength={60}
            placeholder="Ej. Durazno y acero"
            className={fieldClass}
          />
          <span className="mt-1 block text-xs text-muted">
            Queda en tu cuenta para reutilizarlo sin subir la referencia otra vez.
          </span>
        </label>
        {catalog.customLooks.length ? (
          <label className="block">
            <span className={labelClass}>Estilo guardado</span>
            <select name="custom_look_id" defaultValue="" className={fieldClass}>
              <option value="">Ninguno (usar el look elegido abajo)</option>
              {catalog.customLooks.map((look) => (
                <option key={look.id} value={look.id}>
                  {look.name}
                </option>
              ))}
            </select>
            <span className="mt-1 block text-xs text-muted">
              Si subes una referencia, esa tiene prioridad sobre el estilo guardado.{' '}
              <a href="/app/looks" className="text-accent">
                Gestionar mis looks
              </a>
            </span>
          </label>
        ) : null}
        </>
      ) : null}
      </FormSection>

      <FormSection step={2} title="Formato y duración">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <VisualModeField value={visualMode} onChange={setVisualMode} durationSec={durationSec} sceneCount={plan.sceneCount} />
        <OrientationField value={orientation} onChange={setOrientation} />
        <DurationField
          value={durationSec}
          onChange={setDurationSec}
          hint={`${plan.sceneCount} escenas · clip ${plan.clipSec}s · locución ~${plan.speechSec}s por toma`}
        />
        <LanguageField />
        <ModeField />
      </div>
      </FormSection>

      <FormSection step={3} title="Voz y música">
      <div className="grid gap-5 sm:grid-cols-2">
        <VoiceField catalog={catalog} />
        <MusicField catalog={catalog} />
      </div>
      </FormSection>

      <FormSection step={4} title="Marca" hint="Logo y contacto que aparecen en el video. Se rellenan con los datos de tu marca.">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <BrandFields
          catalog={catalog}
          logoKey={logoKey}
          onLogoChange={setLogoKey}
          bumper={bumper}
          onBumperChange={setBumper}
        />
      </div>
      </FormSection>

      <FormSection step={5} title="Look del video">
      <VideoLookEditor orientation={orientation} defaultLook={lookKey} onChange={setLookKey} />
      {motionOnly ? (
        <p className="text-xs text-muted">
          ¿Quieres ver cómo se dibuja cada escena en cada look?{' '}
          <a href="/app/galeria" className="text-accent">
            Abrir la galería
          </a>
        </p>
      ) : null}
      </FormSection>

      <Customize>
      {bumper !== 'none' ? (
        <BumperLookEditor
          orientation={orientation}
          defaultLook={catalog.defaultBumperLook}
          logoUrl={logoFileUrl(catalog, logoKey)}
          brandName={catalog.brandName}
          contactUrl={catalog.defaultContactUrl}
          contactPhone={catalog.defaultContactPhone}
          previewKind={bumper === 'in_out' ? 'in' : 'out'}
        />
      ) : null}

      <CaptionLookEditor orientation={orientation} />
      </Customize>

      <SubmitBar>
      <button type="submit" className={submitClass}>
        {visualMode === 'motion_ai' ? 'Generar video Remotion + IA' : motionOnly ? 'Generar video 100 % Remotion' : 'Generar video con stock'}
      </button>
      </SubmitBar>
    </form>
  )
}

function AiForm({ catalog }: { catalog: HubCatalog }) {
  const [orientation, setOrientation] = useState<'horizontal' | 'vertical'>('vertical')
  const [durationSec, setDurationSec] = useState(DEFAULT_DURATION_SEC)
  const [videoModel, setVideoModel] = useState(catalog.defaultVideoModel)
  const [logoKey, setLogoKey] = useState('')
  const [bumper, setBumper] = useState('out')
  const plan = scenePlan({
    durationSec,
    videoModel: videoModel === 'ken_burns' ? 'ken_burns' : videoModel,
  })
  return (
    <form action="/api/videos/create-ai" method="post" className="space-y-8">
      <FormSection step={1} title="Qué quieres contar y cómo se ve">
      <label className="block">
        <span className={labelClass}>Qué querés contar</span>
        <textarea
          name="prompt"
          required
          minLength={12}
          rows={4}
          placeholder="Video sobre cómo funciona nuestro café de especialidad, del grano al taller de barismo."
          className={`${fieldClass} leading-relaxed`}
        />
        <span className="mt-1 block text-xs text-muted">
          El estilo se aplica a todas las stills. El movimiento lo pedís aparte: la IA propone cómo
          se animan personajes y objetos, y lo podés editar antes de gastar clips.
        </span>
      </label>

      <label className="block">
        <span className={labelClass}>Estilo visual</span>
        <select
          name="visual_style"
          defaultValue={catalog.defaultVisualStyle}
          className={fieldClass}
        >
          {catalog.visualStyles.map((style) => (
            <option key={style.key} value={style.key}>
              {style.label}
              {style.note ? ` · ${style.note}` : ''}
            </option>
          ))}
        </select>
        <span className="mt-1 block text-xs text-muted">
          Candado de look: mismo material, luz y elenco en todas las stills. El cliente firma las
          imágenes antes de gastar en animación.
        </span>
      </label>
      </FormSection>

      <FormSection step={2} title="Formato y duración">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <OrientationField value={orientation} onChange={setOrientation} />
        <DurationField
          value={durationSec}
          onChange={setDurationSec}
          hint={`${plan.sceneCount} escenas · clip ${plan.clipSec}s · locución ~${plan.speechSec}s por toma`}
        />
        <LanguageField />
        <ModeField />
      </div>
      </FormSection>

      <FormSection step={3} title="Imágenes y animación" hint="Qué modelos generan las imágenes y cómo se animan. Los modelos con más calidad cuestan más.">
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block">
          <span className={labelClass}>Modelo de imagen</span>
          <select
            name="image_model"
            defaultValue={catalog.defaultImageModel}
            className={fieldClass}
          >
            {catalog.imageModels.map((model) => (
              <option key={model.key} value={model.key}>
                {model.label}
                {model.note ? ` · ${model.note}` : ''}
              </option>
            ))}
          </select>
        </label>
      </div>
      <MotionField
        catalog={catalog}
        videoModel={videoModel}
        onVideoModelChange={setVideoModel}
      />
      </FormSection>

      <FormSection step={4} title="Voz y música">
      <div className="grid gap-5 sm:grid-cols-2">
        <VoiceField catalog={catalog} />
        <MusicField catalog={catalog} defaultKey="cinematic" />
      </div>
      </FormSection>

      <FormSection step={5} title="Marca" hint="Logo y contacto que aparecen en el video.">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <BrandFields
          catalog={catalog}
          logoKey={logoKey}
          onLogoChange={setLogoKey}
          bumper={bumper}
          onBumperChange={setBumper}
        />
      </div>
      </FormSection>

      <Customize>
      {bumper !== 'none' ? (
        <BumperLookEditor
          orientation={orientation}
          defaultLook={catalog.defaultBumperLook}
          logoUrl={logoFileUrl(catalog, logoKey)}
          brandName={catalog.brandName}
          contactUrl={catalog.defaultContactUrl}
          contactPhone={catalog.defaultContactPhone}
          previewKind={bumper === 'in_out' ? 'in' : 'out'}
        />
      ) : null}

      <CaptionLookEditor orientation={orientation} />
      </Customize>

      <SubmitBar>
      <button type="submit" className={submitClass}>
        Generar video con IA
      </button>
      </SubmitBar>
    </form>
  )
}

function PresenterForm({ catalog }: { catalog: HubCatalog }) {
  const [orientation, setOrientation] = useState<'horizontal' | 'vertical'>('vertical')
  const [durationSec, setDurationSec] = useState(DEFAULT_DURATION_SEC)
  const [avatarId, setAvatarId] = useState('')
  const [logoKey, setLogoKey] = useState('')
  const [bumper, setBumper] = useState('out')
  const plan = scenePlan({ durationSec, videoModel: catalog.defaultVideoModel })
  return (
    <form action="/api/videos/create-ai" method="post" className="space-y-8">
      <input type="hidden" name="motion" value="presenter" />
      <input type="hidden" name="video_model" value="heygen/avatar-iv" />
      <input type="hidden" name="visual_style" value={catalog.defaultVisualStyle} />
      <FormSection step={1} title="Qué quieres contar">
      <label className="block">
        <span className={labelClass}>Qué querés contar</span>
        <textarea
          name="prompt"
          required
          minLength={12}
          rows={4}
          placeholder="Video para promocionar el servicio de mudanzas locales: rápido, precio fijo y seguro incluido."
          className={`${fieldClass} leading-relaxed`}
        />
        <span className="mt-1 block text-xs text-muted">
          El plan propone qué tomas son del presentador y cuáles de stock. En la revisión elegís la
          cara, cuántas tomas con IA van y en qué orden, con la acción de cada una.
        </span>
      </label>
      </FormSection>

      <FormSection step={2} title="El presentador" hint="Quién aparece en pantalla y dónde arranca la escena.">
      {catalog.avatars.length ? (
        <label className="block">
          <span className={labelClass}>Avatar guardado</span>
          <select
            name="avatar_id"
            value={avatarId}
            onChange={(event) => setAvatarId(event.target.value)}
            className={fieldClass}
          >
            <option value="">Nuevo, a partir de la descripción</option>
            {catalog.avatars.map((avatar) => (
              <option key={avatar.id} value={avatar.id}>
                {avatar.name}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs text-muted">
            La cara se conserva. Este video la viste en otros lugares, con otra ropa y otro fondo.
          </span>
        </label>
      ) : (
        <input type="hidden" name="avatar_id" value="" />
      )}
      <label className="block">
        <span className={labelClass}>La persona</span>
        <textarea
          name="person"
          required={!avatarId}
          rows={3}
          maxLength={2000}
          placeholder="Mujer de unos 35 años, piel morena, pelo negro corto, mirada directa. Rasgos concretos, sin estilo de dibujo."
          className={`${fieldClass} leading-relaxed`}
        />
      </label>
      <label className="block">
        <span className={labelClass}>Escenario de partida</span>
        <textarea
          name="scenario"
          required
          rows={3}
          maxLength={2000}
          placeholder="Oficina luminosa, camisa azul, fondo de cajas de mudanza y un camión en la calle."
          className={`${fieldClass} leading-relaxed`}
        />
        <span className="mt-1 block text-xs text-muted">
          El retrato sale de frente y con la boca cerrada. Cada toma del presentador puede cambiar
          este lugar, la ropa y el fondo.
        </span>
      </label>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block">
          <span className={labelClass}>Modelo de imagen</span>
          <select name="image_model" defaultValue={catalog.defaultImageModel} className={fieldClass}>
            {catalog.imageModels.map((model) => (
              <option key={model.key} value={model.key}>
                {model.label}
                {model.note ? ` · ${model.note}` : ''}
              </option>
            ))}
          </select>
        </label>
      </div>
      </FormSection>

      <FormSection step={3} title="Formato y duración">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <OrientationField value={orientation} onChange={setOrientation} />
        <DurationField
          value={durationSec}
          onChange={setDurationSec}
          hint={`${plan.sceneCount} escenas · presentador + stock`}
        />
        <LanguageField />
        <ModeField />
      </div>
      </FormSection>

      <FormSection step={4} title="Voz y música">
      <div className="grid gap-5 sm:grid-cols-2">
        <VoiceField catalog={catalog} />
        <MusicField catalog={catalog} defaultKey="cinematic" />
      </div>
      </FormSection>

      <FormSection step={5} title="Marca" hint="Logo y contacto que aparecen en el video.">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <BrandFields
          catalog={catalog}
          logoKey={logoKey}
          onLogoChange={setLogoKey}
          bumper={bumper}
          onBumperChange={setBumper}
        />
      </div>
      </FormSection>

      <Customize>
      {bumper !== 'none' ? (
        <BumperLookEditor
          orientation={orientation}
          defaultLook={catalog.defaultBumperLook}
          logoUrl={logoFileUrl(catalog, logoKey)}
          brandName={catalog.brandName}
          contactUrl={catalog.defaultContactUrl}
          contactPhone={catalog.defaultContactPhone}
          previewKind={bumper === 'in_out' ? 'in' : 'out'}
        />
      ) : null}
      <CaptionLookEditor orientation={orientation} />
      </Customize>

      <SubmitBar>
      <button type="submit" className={submitClass}>
        Generar presentador + stock
      </button>
      </SubmitBar>
    </form>
  )
}

function MotionField({
  catalog,
  videoModel,
  onVideoModelChange,
}: {
  catalog: HubCatalog
  videoModel: string
  onVideoModelChange: (key: string) => void
}) {
  const motion = videoModel === 'ken_burns' ? 'ken_burns' : 'animate'
  const liveModels = catalog.videoModels.filter((model) => model.key !== 'ken_burns')

  return (
    <fieldset className="border border-line p-4">
      <legend className={labelClass}>Movimiento de escena</legend>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label
          className={`flex cursor-pointer flex-col gap-1 border px-3 py-3 text-sm ${
            motion === 'animate' ? 'border-primary bg-primary/10' : 'border-line'
          }`}
        >
          <span className="flex items-center gap-2 font-medium">
            <input
              type="radio"
              name="motion"
              value="animate"
              checked={motion === 'animate'}
              onChange={() => {
                if (videoModel === 'ken_burns') onVideoModelChange(catalog.defaultVideoModel)
              }}
            />
            Animar con IA
          </span>
          <span className="pl-6 text-xs text-muted">
            La IA propone el movimiento de personajes, objetos y entorno. Lo editás en la
            revisión. Gasta clips de video.
          </span>
        </label>
        <label
          className={`flex cursor-pointer flex-col gap-1 border px-3 py-3 text-sm ${
            motion === 'ken_burns' ? 'border-primary bg-primary/10' : 'border-line'
          }`}
        >
          <span className="flex items-center gap-2 font-medium">
            <input
              type="radio"
              name="motion"
              value="ken_burns"
              checked={motion === 'ken_burns'}
              onChange={() => onVideoModelChange('ken_burns')}
            />
            Solo paneo
          </span>
          <span className="pl-6 text-xs text-muted">
            La still no se anima: zoom suave de cámara. No llama al modelo de video.
          </span>
        </label>
      </div>
      {motion === 'animate' ? (
        <label className="mt-4 block">
          <span className={labelClass}>Modelo de video</span>
          <select
            name="video_model"
            value={videoModel === 'ken_burns' ? catalog.defaultVideoModel : videoModel}
            onChange={(event) => onVideoModelChange(event.target.value)}
            className={fieldClass}
          >
            {liveModels.map((model) => (
              <option key={model.key} value={model.key}>
                {model.label}
                {model.note ? ` · ${model.note}` : ''}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <input type="hidden" name="video_model" value="ken_burns" />
      )}
    </fieldset>
  )
}

function RealEstateForm({ catalog }: { catalog: HubCatalog }) {
  const [orientation, setOrientation] = useState<'horizontal' | 'vertical'>('vertical')
  const [logoKey, setLogoKey] = useState('')
  const [bumper, setBumper] = useState('out')
  return (
    <form
      action="/api/videos/create-real-estate"
      method="post"
      encType="multipart/form-data"
      className="space-y-8"
    >
      <FormSection step={1} title="La propiedad">
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block">
          <span className={labelClass}>Título de la propiedad</span>
          <input name="title" required maxLength={200} className={fieldClass} />
        </label>
      </div>
      <LocationPicker inputClass={fieldClass} labelClass={labelClass} />

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
        <label className="block">
          <span className={labelClass}>Niveles</span>
          <input name="levels" maxLength={10} placeholder="2" inputMode="numeric" className={fieldClass} />
        </label>
        <label className="block">
          <span className={labelClass}>Precio</span>
          <input name="price" maxLength={80} placeholder="$4,200,000" className={fieldClass} />
        </label>
        <label className="block">
          <span className={labelClass}>Recámaras</span>
          <input name="bedrooms" maxLength={20} className={fieldClass} />
        </label>
        <label className="block">
          <span className={labelClass}>Baños</span>
          <input name="bathrooms" maxLength={20} className={fieldClass} />
        </label>
        <label className="block">
          <span className={labelClass}>Superficie</span>
          <input name="area" maxLength={40} placeholder="180 m²" className={fieldClass} />
        </label>
      </div>

      <label className="block">
        <span className={labelClass}>Amenidades</span>
        <input
          name="amenities"
          maxLength={2000}
          placeholder="Alberca, roof garden, seguridad 24/7"
          className={fieldClass}
        />
      </label>

      <label className="block">
        <span className={labelClass}>Notas del asesor</span>
        <textarea name="notes" rows={3} maxLength={4000} className={`${fieldClass} leading-relaxed`} />
      </label>
      </FormSection>

      <FormSection step={2} title="Fotos y textos">
      <label className="block">
        <span className={labelClass}>Fotos de la propiedad</span>
        <input
          type="file"
          name="files"
          multiple
          required
          accept="image/jpeg,image/png,image/webp"
          className={`${fieldClass} font-mono text-xs`}
        />
        <span className="mt-1 block text-xs text-muted">
          Hasta 40 fotos. Vos elegís cuáles entran y en qué orden; la IA las describe después. La
          duración sale de las fotos del recorrido (~10 s cada una), no del volumen subido.
        </span>
      </label>

      <fieldset className="border border-line p-4">
        <legend className={labelClass}>Voces de copy a generar</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {catalog.copyVoices.map((preset, index) => (
            <label key={preset.key} className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                name="copyVoices[]"
                value={preset.key}
                defaultChecked={index < 3}
                className="mt-1"
              />
              <span>
                {preset.label}
                {preset.note ? <span className="block text-xs text-muted">{preset.note}</span> : null}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      </FormSection>

      <FormSection step={3} title="Formato">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <OrientationField value={orientation} onChange={setOrientation} />
        <LanguageField />
        <ModeField />
      </div>
      </FormSection>

      <FormSection step={4} title="Voz y música">
      <div className="grid gap-5 sm:grid-cols-2">
        <VoiceField catalog={catalog} />
        <MusicField catalog={catalog} defaultKey="real_estate" />
      </div>
      </FormSection>

      <FormSection step={5} title="Marca" hint="Logo y contacto que aparecen en el video.">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <BrandFields
          catalog={catalog}
          logoKey={logoKey}
          onLogoChange={setLogoKey}
          bumper={bumper}
          onBumperChange={setBumper}
        />
      </div>
      </FormSection>

      <Customize>
      {bumper !== 'none' ? (
        <BumperLookEditor
          orientation={orientation}
          defaultLook={catalog.defaultBumperLook}
          logoUrl={logoFileUrl(catalog, logoKey)}
          brandName={catalog.brandName}
          contactUrl={catalog.defaultContactUrl}
          contactPhone={catalog.defaultContactPhone}
          previewKind={bumper === 'in_out' ? 'in' : 'out'}
        />
      ) : null}

      <CaptionLookEditor orientation={orientation} />
      </Customize>

      <SubmitBar>
      <button type="submit" className={submitClass}>
        Generar recorrido de la propiedad
      </button>
      </SubmitBar>
    </form>
  )
}

function RecordingForm() {
  return (
    <form action="/api/videos/create-recording" method="post" encType="multipart/form-data" className="space-y-8">
      <FormSection step={1} title="Tu grabación">
      <p className="max-w-2xl text-sm text-muted">
        Sube un video tuyo hablando a cámara (mp4, mov o webm, hasta 300 MB). Se transcribe, se proponen gráficos y
        cambios de modo, y antes de renderizar lo revisas en una línea de tiempo. Usa tu propia voz: no genera locución.
      </p>
      <label className="block">
        <span className={labelClass}>Grabación</span>
        <input name="recording" type="file" required accept="video/mp4,video/quicktime,video/webm" className={fieldClass} />
      </label>
      <label className="block">
        <span className={labelClass}>Título (opcional)</span>
        <input name="title" maxLength={200} className={fieldClass} />
      </label>
      </FormSection>

      <FormSection step={2} title="Formato y look">
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block">
          <span className={labelClass}>Formato</span>
          <select name="orientation" defaultValue="vertical" className={fieldClass}>
            <option value="vertical">Vertical 9:16</option>
            <option value="horizontal">Horizontal 16:9</option>
          </select>
        </label>
        <label className="block">
          <span className={labelClass}>Idioma</span>
          <select name="language" defaultValue="es" className={fieldClass}>
            <option value="es">Español</option>
            <option value="en">English</option>
            <option value="de">Deutsch</option>
            <option value="pt">Português</option>
          </select>
        </label>
        <label className="block">
          <span className={labelClass}>Look de los gráficos</span>
          <select name="video_look" defaultValue="social" className={fieldClass}>
            {VIDEO_LOOK_CATALOG.map((look) => (
              <option key={look.key} value={look.key}>
                {look.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      </FormSection>

      <SubmitBar>
      <button type="submit" className={submitClass}>
        Subir y transcribir
      </button>
      </SubmitBar>
    </form>
  )
}

function SocialForm({ catalog }: { catalog: HubCatalog }) {
  const [logoKey, setLogoKey] = useState('')
  return (
    <form
      action="/api/videos/create-social"
      method="post"
      encType="multipart/form-data"
      className="space-y-8"
      onSubmit={(event) => {
        if (event.currentTarget.images_over_limit) {
          event.preventDefault()
          window.alert(`Máximo ${MAX_SOCIAL_SLIDES} imágenes. Quitá las que sobran y volvé a generar.`)
        }
      }}
    >
      <FormSection step={1} title="Qué quieres postear">
      <label className="block">
        <span className={labelClass}>Qué querés postear</span>
        <textarea
          name="prompt"
          required
          minLength={8}
          rows={4}
          placeholder="Carrusel con tres errores al vender una casa y qué hacer en cada caso."
          className={`${fieldClass} leading-relaxed`}
        />
      </label>
      </FormSection>

      <FormSection step={2} title="Formato y diseño">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <label className="block">
          <span className={labelClass}>Red y tamaño</span>
          <select name="format" defaultValue="instagram_feed" className={fieldClass}>
            {catalog.formats.map((format) => (
              <option key={format.key} value={format.key}>
                {format.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className={labelClass}>Tipo</span>
          <select name="postType" defaultValue="carousel" className={fieldClass}>
            <option value="carousel">Carrusel</option>
            <option value="single">Placa única</option>
          </select>
        </label>
        <label className="block">
          <span className={labelClass}>Estilo de carrusel</span>
          <input
            name="carouselKind"
            maxLength={40}
            placeholder="tips, antes y después, checklist"
            className={fieldClass}
          />
        </label>
        <label className="block">
          <span className={labelClass}>Diseño</span>
          <select name="design" defaultValue="auto" className={fieldClass}>
            <option value="auto">Auto: varía layout y paleta</option>
            {catalog.socialLayouts.map((row) => (
              <option key={row.key} value={row.key}>
                {row.label}
                {row.note ? ` · ${row.note}` : ''}
              </option>
            ))}
          </select>
          <span className="mt-1 block text-xs text-muted">
            Remotion compone tipo real (Fraunces + Plex). La IA no escribe sobre la foto.
          </span>
        </label>
        <ModeField />
        <LanguageField />
      </div>
      </FormSection>

      <FormSection step={3} title="Marca">
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <BrandFields catalog={catalog} includeBumper={false} logoKey={logoKey} onLogoChange={setLogoKey} />
      </div>
      </FormSection>

      <FormSection step={4} title="Imágenes">
      <SocialImagePicker />
      </FormSection>

      <SubmitBar>
      <button type="submit" className={submitClass}>
        Generar post
      </button>
      </SubmitBar>
    </form>
  )
}
