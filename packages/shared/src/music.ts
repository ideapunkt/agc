export type MusicMood =
  | ''
  | 'energia'
  | 'calma'
  | 'cinema'
  | 'corporate'
  | 'electro'
  | 'acustica'
  | 'vlog'
  | 'fun'
  | 'news'

export type MusicTrack = {
  key: string
  label: string
  note: string
  mood: MusicMood
  /** Archivo en packages/remotion/public/music/ */
  file: string
  volume: number
  title: string
  artist: string
  license: string
  sourceUrl: string
  /** Duración real de la pista (la composición hace loop si el video es más largo). */
  durationSec: number
  previewUrl: string
  remoteUrl: string
}

export const MUSIC_MOODS: { key: MusicMood | 'all'; label: string }[] = [
  { key: 'all', label: 'Todas' },
  { key: 'energia', label: 'Energía' },
  { key: 'calma', label: 'Calma' },
  { key: 'cinema', label: 'Cine' },
  { key: 'corporate', label: 'Corporativa' },
  { key: 'electro', label: 'Electrónica' },
  { key: 'acustica', label: 'Acústica' },
  { key: 'vlog', label: 'Vlog' },
  { key: 'fun', label: 'Juguetona' },
  { key: 'news', label: 'Noticias' },
]

const KM = {
  artist: 'Kevin MacLeod',
  license: 'CC BY 4.0',
  sourceUrl: 'https://incompetech.com/',
}

const PX = {
  license: 'Pixabay Content License',
  sourceUrl: 'https://pixabay.com/music/',
}

const INCOMPETECH = 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/'

export const MUSIC_REMOTE_URLS: Record<string, string> = {
  upbeat: INCOMPETECH + encodeURIComponent('Carefree.mp3'),
  calm: INCOMPETECH + encodeURIComponent('Dreamy Flashback.mp3'),
  cinematic: INCOMPETECH + encodeURIComponent('Impact Moderato.mp3'),
  real_estate: INCOMPETECH + encodeURIComponent('Somewhere Sunny.mp3'),
  corporate: INCOMPETECH + encodeURIComponent('Local Forecast.mp3'),
  playful: INCOMPETECH + encodeURIComponent('Fluffing a Duck.mp3'),
  hopeful: INCOMPETECH + encodeURIComponent('Bright Wish.mp3'),
  acoustic: INCOMPETECH + encodeURIComponent('Easy Lemon.mp3'),
  march: INCOMPETECH + encodeURIComponent('Bumbly March.mp3'),
  mystery: INCOMPETECH + encodeURIComponent('Hidden Agenda.mp3'),
  px_lofi: 'https://cdn.pixabay.com/audio/2023/07/30/audio_e0908e8569.mp3',
  px_lofi_book: 'https://cdn.pixabay.com/audio/2024/01/15/audio_9914e58808.mp3',
  px_slow: 'https://cdn.pixabay.com/audio/2024/06/25/audio_7bfb8d2ab0.mp3',
  px_dreams: 'https://cdn.pixabay.com/audio/2024/11/29/audio_45bbd49c34.mp3',
  px_night: 'https://cdn.pixabay.com/audio/2023/01/01/audio_816821e627.mp3',
  px_forest: 'https://cdn.pixabay.com/audio/2024/01/05/audio_df760de79f.mp3',
  px_eona: 'https://cdn.pixabay.com/audio/2025/05/29/audio_b92a610839.mp3',
  px_gardens: 'https://cdn.pixabay.com/audio/2025/02/19/audio_3b45f7d855.mp3',
  px_piano: 'https://cdn.pixabay.com/audio/2024/10/28/audio_6438122991.mp3',
  px_ethereal: 'https://cdn.pixabay.com/audio/2024/03/08/audio_6dff602fae.mp3',
  px_corp_soft: 'https://cdn.pixabay.com/audio/2025/09/23/audio_ec4233c461.mp3',
  px_corporate: 'https://cdn.pixabay.com/audio/2025/12/12/audio_6b1fec2dff.mp3',
  px_corp_up: 'https://cdn.pixabay.com/audio/2025/09/07/audio_1dcbce3454.mp3',
  px_corp_nc: 'https://cdn.pixabay.com/audio/2025/12/10/audio_737472d9be.mp3',
  px_doc: 'https://cdn.pixabay.com/audio/2023/10/03/audio_ff0e1ce26c.mp3',
  px_tech: 'https://cdn.pixabay.com/audio/2024/09/16/audio_a10608d6cd.mp3',
  px_eco: 'https://cdn.pixabay.com/audio/2023/04/08/audio_5fd3e66ac3.mp3',
  px_design: 'https://cdn.pixabay.com/audio/2025/05/20/audio_ec1f11ca43.mp3',
  px_better: 'https://cdn.pixabay.com/audio/2024/01/16/audio_e2b992254f.mp3',
  px_upbeat_px: 'https://cdn.pixabay.com/audio/2025/11/08/audio_6dfb853ab5.mp3',
  px_energy: 'https://cdn.pixabay.com/audio/2025/07/20/audio_d39b1267f3.mp3',
  px_miracle: 'https://cdn.pixabay.com/audio/2023/01/06/audio_d74b2d0ff4.mp3',
  px_powerful: 'https://cdn.pixabay.com/audio/2022/10/05/audio_686ddcce85.mp3',
  px_drop: 'https://cdn.pixabay.com/audio/2022/10/25/audio_3ea72d75c6.mp3',
  px_afro: 'https://cdn.pixabay.com/audio/2022/04/27/audio_67bcf729cf.mp3',
  px_amapiano: 'https://cdn.pixabay.com/audio/2023/05/07/audio_a614cb257b.mp3',
  px_vlog: 'https://cdn.pixabay.com/audio/2023/02/27/audio_5d7788ef2d.mp3',
  px_vlog_beat: 'https://cdn.pixabay.com/audio/2025/06/04/audio_cdce856ddb.mp3',
  px_vlog_ad: 'https://cdn.pixabay.com/audio/2024/12/09/audio_5c5be993bd.mp3',
  px_lifestyle: 'https://cdn.pixabay.com/audio/2023/02/03/audio_534a89f910.mp3',
  px_travel: 'https://cdn.pixabay.com/audio/2024/04/14/audio_5d6668b1f0.mp3',
  px_weeknds: 'https://cdn.pixabay.com/audio/2022/10/12/audio_061cead49a.mp3',
  px_flow: 'https://cdn.pixabay.com/audio/2024/05/24/audio_46382ae035.mp3',
  px_epic: 'https://cdn.pixabay.com/audio/2025/12/10/audio_cdd263b180.mp3',
  px_cinema_px: 'https://cdn.pixabay.com/audio/2025/11/10/audio_2b5b4b8f9c.mp3',
  px_trailer: 'https://cdn.pixabay.com/audio/2021/10/15/audio_2320f2b0bc.mp3',
  px_drama: 'https://cdn.pixabay.com/audio/2023/01/27/audio_e649bbdf58.mp3',
  px_mystery_px: 'https://cdn.pixabay.com/audio/2022/12/29/audio_265ab80d58.mp3',
  px_risk: 'https://cdn.pixabay.com/audio/2023/01/27/audio_3d61eda8c6.mp3',
  px_longway: 'https://cdn.pixabay.com/audio/2023/09/13/audio_ee2221f74c.mp3',
  px_cyber: 'https://cdn.pixabay.com/audio/2025/04/21/audio_ed6f0ed574.mp3',
  px_future: 'https://cdn.pixabay.com/audio/2023/04/17/audio_ae4d57086a.mp3',
  px_infinity: 'https://cdn.pixabay.com/audio/2022/10/18/audio_31c2730e64.mp3',
  px_bass: 'https://cdn.pixabay.com/audio/2024/07/30/audio_09a1a55404.mp3',
  px_garage: 'https://cdn.pixabay.com/audio/2023/08/21/audio_802aa722fc.mp3',
  px_jungle: 'https://cdn.pixabay.com/audio/2025/05/21/audio_fa20813ea6.mp3',
  px_break: 'https://cdn.pixabay.com/audio/2023/10/24/audio_9408f7326a.mp3',
  px_summer: 'https://cdn.pixabay.com/audio/2023/06/06/audio_cbcfcb18e6.mp3',
  px_nature: 'https://cdn.pixabay.com/audio/2022/10/14/audio_9939f792cb.mp3',
  px_soul: 'https://cdn.pixabay.com/audio/2023/05/09/audio_3dc71287de.mp3',
  px_funk: 'https://cdn.pixabay.com/audio/2024/04/12/audio_3118cb3f2a.mp3',
  px_fashion: 'https://cdn.pixabay.com/audio/2022/12/27/audio_d6b5851a2b.mp3',
  px_fresh: 'https://cdn.pixabay.com/audio/2025/03/18/audio_5834a77ab9.mp3',
  px_playful_px: 'https://cdn.pixabay.com/audio/2025/09/30/audio_43a4d0966c.mp3',
  px_kids: 'https://cdn.pixabay.com/audio/2025/09/08/audio_7e9f339833.mp3',
  px_news: 'https://cdn.pixabay.com/audio/2025/10/14/audio_7a423da5ba.mp3',
}

function formatDuration(sec: number) {
  if (!sec) return ''
  const m = Math.floor(sec / 60)
  const s = Math.round(sec % 60)
  if (!m) return `${s} s`
  return s ? `${m} min ${s} s` : `${m} min`
}

function noteOf(title: string, artist: string, durationSec: number) {
  return [title, artist, formatDuration(durationSec)].filter(Boolean).join(' · ')
}

function track(
  row: Omit<MusicTrack, 'note' | 'file' | 'previewUrl' | 'remoteUrl'> & {
    file?: string
    note?: string
    remoteUrl?: string
  },
): MusicTrack {
  const file = row.file ?? (row.key === 'none' ? '' : `${row.key}.mp3`)
  return {
    ...row,
    file,
    note: row.note || noteOf(row.title, row.artist, row.durationSec),
    previewUrl: file ? `/api/music/${row.key}` : '',
    remoteUrl: row.remoteUrl || MUSIC_REMOTE_URLS[row.key] || '',
  }
}

export const MUSIC_CATALOG: MusicTrack[] = [
  track({
    key: 'none',
    label: 'Sin música',
    mood: '',
    volume: 0,
    title: '',
    artist: '',
    license: '',
    sourceUrl: '',
    durationSec: 0,
    file: '',
    note: 'Solo voz',
  }),

  track({ key: 'upbeat', label: 'Upbeat', mood: 'energia', volume: 0.18, title: 'Carefree', durationSec: 205, ...KM }),
  track({ key: 'calm', label: 'Calm', mood: 'calma', volume: 0.16, title: 'Dreamy Flashback', durationSec: 127, ...KM }),
  track({ key: 'cinematic', label: 'Cinematic', mood: 'cinema', volume: 0.16, title: 'Impact Moderato', durationSec: 76, ...KM }),
  track({ key: 'real_estate', label: 'Real estate', mood: 'corporate', volume: 0.17, title: 'Somewhere Sunny', durationSec: 59, ...KM }),
  track({ key: 'corporate', label: 'Corporate', mood: 'corporate', volume: 0.17, title: 'Local Forecast', durationSec: 165, ...KM }),
  track({ key: 'playful', label: 'Playful', mood: 'fun', volume: 0.18, title: 'Fluffing a Duck', durationSec: 67, ...KM }),
  track({ key: 'hopeful', label: 'Hopeful', mood: 'calma', volume: 0.17, title: 'Bright Wish', durationSec: 41, ...KM }),
  track({ key: 'acoustic', label: 'Acoustic', mood: 'acustica', volume: 0.17, title: 'Easy Lemon', durationSec: 126, ...KM }),
  track({ key: 'march', label: 'March', mood: 'fun', volume: 0.16, title: 'Bumbly March', durationSec: 58, ...KM }),
  track({ key: 'mystery', label: 'Mystery', mood: 'cinema', volume: 0.15, title: 'Hidden Agenda', durationSec: 135, ...KM }),

  track({ key: 'px_lofi', label: 'Lofi cozy', mood: 'calma', volume: 0.16, title: 'Good Night', artist: 'FASSounds', durationSec: 147, ...PX }),
  track({ key: 'px_lofi_book', label: 'Lofi book', mood: 'calma', volume: 0.16, title: 'Coverless Book', artist: 'AmbientAUDIOVISION', durationSec: 264, ...PX }),
  track({ key: 'px_slow', label: 'Slow motion', mood: 'calma', volume: 0.15, title: 'In Slow Motion', artist: 'VasilYatsevich', durationSec: 119, ...PX }),
  track({ key: 'px_dreams', label: 'Lost in dreams', mood: 'calma', volume: 0.15, title: 'Lost in Dreams', artist: 'Kulakovka', durationSec: 196, ...PX }),
  track({ key: 'px_night', label: 'Night street', mood: 'calma', volume: 0.16, title: 'Night Street', artist: 'Ashot_Danielyan', durationSec: 141, ...PX }),
  track({ key: 'px_forest', label: 'Midnight forest', mood: 'calma', volume: 0.15, title: 'Midnight Forest', artist: 'Syouki_Takahashi', durationSec: 168, ...PX }),
  track({ key: 'px_eona', label: 'Eona', mood: 'calma', volume: 0.16, title: 'EONA', artist: 'Rockot', durationSec: 152, ...PX }),
  track({ key: 'px_gardens', label: 'Gardens', mood: 'calma', volume: 0.16, title: 'Gardens', artist: 'penguinmusic', durationSec: 117, ...PX }),
  track({ key: 'px_piano', label: 'Piano emocional', mood: 'acustica', volume: 0.16, title: 'Emotional Piano Music', artist: 'SigmaMusicArt', durationSec: 134, ...PX }),
  track({ key: 'px_ethereal', label: 'Ethereal', mood: 'cinema', volume: 0.15, title: 'Ethereal Vistas', artist: 'Denys_Brodovskyi', durationSec: 242, ...PX }),

  track({ key: 'px_corp_soft', label: 'Corporate soft', mood: 'corporate', volume: 0.16, title: 'Soft Inspiring Corporate', artist: 'SigmaMusicArt', durationSec: 149, ...PX }),
  track({ key: 'px_corporate', label: 'Corporate bed', mood: 'corporate', volume: 0.16, title: 'Corporate Background Music', artist: 'FreeMusicForVideo', durationSec: 109, ...PX }),
  track({ key: 'px_corp_up', label: 'Corporate up', mood: 'corporate', volume: 0.17, title: 'Corporate Upbeat Motivational', artist: 'Top-Flow', durationSec: 154, ...PX }),
  track({ key: 'px_corp_nc', label: 'Corporate clean', mood: 'corporate', volume: 0.16, title: 'No Copyright Corporate', artist: 'The_Mountain', durationSec: 134, ...PX }),
  track({ key: 'px_doc', label: 'Documentary', mood: 'corporate', volume: 0.15, title: 'Science Documentary', artist: 'Lexin_Music', durationSec: 127, ...PX }),
  track({ key: 'px_tech', label: 'Tech showreel', mood: 'electro', volume: 0.16, title: 'Creative Technology Showreel', artist: 'Pumpupthemind', durationSec: 110, ...PX }),
  track({ key: 'px_eco', label: 'Eco tech', mood: 'electro', volume: 0.16, title: 'Eco Technology', artist: 'Lexin_Music', durationSec: 122, ...PX }),
  track({ key: 'px_design', label: 'Future design', mood: 'electro', volume: 0.16, title: 'Future Design', artist: 'penguinmusic', durationSec: 74, ...PX }),

  track({ key: 'px_better', label: 'Better day', mood: 'energia', volume: 0.17, title: 'Better Day', artist: 'penguinmusic', durationSec: 91, ...PX }),
  track({ key: 'px_upbeat_px', label: 'Upbeat pixabay', mood: 'energia', volume: 0.17, title: 'Upbeat Music', artist: 'original_soundtrack', durationSec: 112, ...PX }),
  track({ key: 'px_energy', label: 'Energetic', mood: 'energia', volume: 0.17, title: 'Energetic Upbeat', artist: 'Tatamusic', durationSec: 121, ...PX }),
  track({ key: 'px_miracle', label: 'Small miracle', mood: 'energia', volume: 0.17, title: 'A Small Miracle', artist: 'Romarecord1973', durationSec: 77, ...PX }),
  track({ key: 'px_powerful', label: 'Powerful beat', mood: 'energia', volume: 0.16, title: 'Powerful Beat', artist: 'penguinmusic', durationSec: 74, ...PX }),
  track({ key: 'px_drop', label: 'Drop it', mood: 'energia', volume: 0.16, title: 'Drop It', artist: 'Coma-Media', durationSec: 102, ...PX }),
  track({ key: 'px_afro', label: 'Afro dancehall', mood: 'energia', volume: 0.17, title: 'Whip', artist: 'kontraa', durationSec: 164, ...PX }),
  track({ key: 'px_amapiano', label: 'Amapiano', mood: 'energia', volume: 0.17, title: 'Unlock Me', artist: 'kontraa', durationSec: 186, ...PX }),

  track({ key: 'px_vlog', label: 'Modern vlog', mood: 'vlog', volume: 0.17, title: 'Modern Vlog', artist: 'penguinmusic', durationSec: 139, ...PX }),
  track({ key: 'px_vlog_beat', label: 'Vlog beat', mood: 'vlog', volume: 0.17, title: 'Vlog Beat Background', artist: 'Tunetank', durationSec: 96, ...PX }),
  track({ key: 'px_vlog_ad', label: 'Vlog promo', mood: 'vlog', volume: 0.17, title: 'Vlog Music Promo', artist: 'MFCC', durationSec: 62, ...PX }),
  track({ key: 'px_lifestyle', label: 'Lifestyle', mood: 'vlog', volume: 0.16, title: 'Easy Lifestyle', artist: 'music_for_video', durationSec: 166, ...PX }),
  track({ key: 'px_travel', label: 'Travel vlog', mood: 'vlog', volume: 0.16, title: 'For Her Chill Travel', artist: '34910776', durationSec: 133, ...PX }),
  track({ key: 'px_weeknds', label: 'Weeknds', mood: 'vlog', volume: 0.16, title: 'Weeknds', artist: 'DayFox', durationSec: 209, ...PX }),
  track({ key: 'px_flow', label: 'Flow', mood: 'vlog', volume: 0.16, title: 'Flow', artist: 'Loksii', durationSec: 131, ...PX }),

  track({ key: 'px_epic', label: 'Epic cinematic', mood: 'cinema', volume: 0.15, title: 'Epic Cinematic', artist: 'PaulYudin', durationSec: 130, ...PX }),
  track({ key: 'px_cinema_px', label: 'Cine pixabay', mood: 'cinema', volume: 0.15, title: 'Epic Cinematic Background', artist: 'SigmaMusicArt', durationSec: 159, ...PX }),
  track({ key: 'px_trailer', label: 'Hollywood trailer', mood: 'cinema', volume: 0.15, title: 'Epic Hollywood Trailer', artist: 'Good_B_Music', durationSec: 122, ...PX }),
  track({ key: 'px_drama', label: 'Dramatic', mood: 'cinema', volume: 0.15, title: 'Best Dramatic Music', artist: 'NotAIGenerated', durationSec: 181, ...PX }),
  track({ key: 'px_mystery_px', label: 'Dark mystery', mood: 'cinema', volume: 0.14, title: 'Dark Mystery Trailer', artist: 'AlexGrohl', durationSec: 48, ...PX }),
  track({ key: 'px_risk', label: 'Risk', mood: 'cinema', volume: 0.15, title: 'Risk', artist: 'StudioKolomna', durationSec: 73, ...PX }),
  track({ key: 'px_longway', label: 'A long way', mood: 'cinema', volume: 0.15, title: 'A Long Way', artist: 'SergePavkinMusic', durationSec: 273, ...PX }),

  track({ key: 'px_cyber', label: 'Cyberpunk', mood: 'electro', volume: 0.15, title: 'Brain Implant', artist: 'VasilYatsevich', durationSec: 49, ...PX }),
  track({ key: 'px_future', label: 'Futuristic', mood: 'electro', volume: 0.16, title: 'Futuristic Beat', artist: 'NverAvetyanMusic', durationSec: 121, ...PX }),
  track({ key: 'px_infinity', label: 'Password infinity', mood: 'electro', volume: 0.16, title: 'Password Infinity', artist: 'Evgeny_Bardyuzha', durationSec: 146, ...PX }),
  track({ key: 'px_bass', label: 'Future bass', mood: 'electro', volume: 0.16, title: 'Nightfall', artist: 'SoulProdMusic', durationSec: 142, ...PX }),
  track({ key: 'px_garage', label: 'Future garage', mood: 'electro', volume: 0.16, title: 'Deep Future Garage', artist: 'NverAvetyanMusic', durationSec: 126, ...PX }),
  track({ key: 'px_jungle', label: 'Jungle waves', mood: 'electro', volume: 0.16, title: 'Jungle Waves', artist: 'DIMMYSAD', durationSec: 132, ...PX }),
  track({ key: 'px_break', label: 'Breakbeat', mood: 'electro', volume: 0.16, title: 'Drive Breakbeat', artist: 'Rockot', durationSec: 110, ...PX }),

  track({ key: 'px_summer', label: 'Summer walk', mood: 'acustica', volume: 0.17, title: 'Summer Walk', artist: 'folk_acoustic', durationSec: 198, ...PX }),
  track({ key: 'px_nature', label: 'Beat of nature', mood: 'acustica', volume: 0.16, title: 'The Beat of Nature', artist: 'folk_acoustic', durationSec: 173, ...PX }),
  track({ key: 'px_soul', label: 'Call to the soul', mood: 'acustica', volume: 0.16, title: 'A Call to the Soul', artist: 'folk_acoustic_music', durationSec: 159, ...PX }),

  track({ key: 'px_funk', label: 'Groovy funk', mood: 'fun', volume: 0.17, title: 'Groovy Ambient Funk', artist: 'moodmode', durationSec: 136, ...PX }),
  track({ key: 'px_fashion', label: 'Fashion pop', mood: 'fun', volume: 0.17, title: 'Abstract Fashion Pop', artist: 'QubeSounds', durationSec: 93, ...PX }),
  track({ key: 'px_fresh', label: 'So fresh', mood: 'fun', volume: 0.17, title: 'So Fresh', artist: 'Cosmonkey', durationSec: 97, ...PX }),
  track({ key: 'px_playful_px', label: 'Cartoon', mood: 'fun', volume: 0.16, title: 'Funny Cartoon Music', artist: 'original_soundtrack', durationSec: 125, ...PX }),
  track({ key: 'px_kids', label: 'Kids happy', mood: 'fun', volume: 0.16, title: 'Kids Happy Background', artist: 'SigmaMusicArt', durationSec: 88, ...PX }),

  track({ key: 'px_news', label: 'Breaking news', mood: 'news', volume: 0.15, title: 'Breaking News Intro', artist: 'Krasnoshchok', durationSec: 75, ...PX }),
]

export const DEFAULT_MUSIC_KEY = 'upbeat'

export function findMusic(key?: string | null) {
  const fallback = MUSIC_CATALOG.find((m) => m.key === DEFAULT_MUSIC_KEY)!
  if (!key) return fallback
  return MUSIC_CATALOG.find((m) => m.key === key) || fallback
}

export function musicRemoteUrl(key: string) {
  return MUSIC_REMOTE_URLS[key] || ''
}

export function musicPreviewPath(key: string) {
  const track = MUSIC_CATALOG.find((item) => item.key === key)
  return track?.previewUrl || ''
}

/** Texto corto para la cortinilla de salida. Vacío si no hay pista. */
export function musicCreditLine(track?: MusicTrack | null) {
  if (!track || track.key === 'none' || !track.title || !track.artist) return ''
  return `${track.title} — ${track.artist}`
}

export function musicLicenseLine(track?: MusicTrack | null) {
  if (!track || track.key === 'none' || !track.license) return ''
  const host = track.sourceUrl.replace(/^https?:\/\//, '').replace(/\/+$/, '')
  return host ? `${track.license} · ${host}` : track.license
}
