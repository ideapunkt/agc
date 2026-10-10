export type CatalogVoice = {
  key: string
  voiceId: string
  label: string
  note: string
  aliases: string[]
}

/** Voces de ElevenLabs del producto. `voice` acepta la clave, un alias (a–l) o el voice_id. */
export const VOICE_CATALOG: CatalogVoice[] = [
  { key: 'jose', aliases: ['a'], voiceId: 'y2ijeTfmnXjzheHO6zeN', label: 'Jose', note: 'México, locutor' },
  { key: 'janninn', aliases: ['b'], voiceId: 'wzREoze9oLr4unDbCve9', label: 'Janninn Sepúlveda', note: 'mujer, narración' },
  { key: 'enrique', aliases: ['c'], voiceId: 'iDEmt5MnqUotdwCIVplo', label: 'Enrique Mondragón', note: 'México, narración' },
  { key: 'arthur', aliases: ['d'], voiceId: '6BEk9bRlUBhlAoIbhBYK', label: 'Arthur', note: 'joven, narración' },
  { key: 'esme', aliases: ['e'], voiceId: 'dZtUsFRKkioPsu9syJF6', label: 'Esme', note: 'noticias' },
  { key: 'fernanda', aliases: ['f'], voiceId: 'NyQ87MpRGbszyh7rZLXM', label: 'Fernanda', note: 'México, mujer' },
  { key: 'otto', aliases: ['g'], voiceId: 'FTNCalFNG5bRnkkaP5Ug', label: 'Otto', note: 'alemán, hombre, estudio' },
  { key: 'leon', aliases: ['h'], voiceId: 're2r5d74PqDzicySNW0I', label: 'Leon Stern', note: 'alemán, hombre, grave' },
  { key: 'marcus', aliases: ['i'], voiceId: 'aDYxt2YzboRX5QmntZNE', label: 'Marcus', note: 'alemán, hombre, periodista' },
  { key: 'leonie', aliases: ['j'], voiceId: 'uvysWDLbKpA4XvpD3GI6', label: 'Leonie', note: 'alemán, mujer, estudio' },
  { key: 'emilia', aliases: ['k'], voiceId: 'Dt2jDzhoZC0pZw5bmy2S', label: 'Emilia', note: 'alemán, mujer, narración' },
  { key: 'franziska', aliases: ['l'], voiceId: 'NX39CipaoYitJ3sMwH5I', label: 'Franziska', note: 'alemán, mujer, noticias' },
]

export const DEFAULT_VOICE_KEY = VOICE_CATALOG[0]!.key
export const DEFAULT_VOICE_ID = VOICE_CATALOG[0]!.voiceId

const RAW_VOICE_ID = /^[a-zA-Z0-9]{16,30}$/

export function findVoice(raw: string): CatalogVoice | undefined {
  const value = raw.trim()
  if (!value) return undefined
  const lower = value.toLowerCase()
  return VOICE_CATALOG.find(
    (voice) => voice.key === lower || voice.aliases.includes(lower) || voice.voiceId === value,
  )
}

export function listCatalogVoices() {
  return VOICE_CATALOG.map((voice) => ({
    key: voice.key,
    label: voice.label,
    note: voice.note,
    default: voice.key === DEFAULT_VOICE_KEY,
  }))
}

export function resolveVoiceId(input?: string): string {
  const raw = (input || process.env.ELEVENLABS_VOICE_ID || DEFAULT_VOICE_KEY).trim()
  const found = findVoice(raw)
  if (found) return found.voiceId
  if (RAW_VOICE_ID.test(raw)) return raw
  const keys = VOICE_CATALOG.map((voice) => voice.key).join(', ')
  throw new Error(`Voz desconocida "${raw}". Usá list_voices o una clave (${keys}).`)
}
