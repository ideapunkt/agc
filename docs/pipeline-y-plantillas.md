# Pipeline de video y cómo ampliarlo

Guía para quien vaya a tocar el montaje: cómo viaja un video desde el pedido hasta el MP4, y los pasos
para añadir un look (plantilla) o un tipo de escena nuevo. Las rutas son del repositorio; el avance y los
cambios están en `agc.md`.

## 1. De la petición al MP4

```
web / MCP ──► PocketBase (videos + jobs) ──► worker ──► Remotion ──► MP4
```

1. **Petición.** La web (`apps/web`) o el MCP (`apps/mcp`) crean un `video` y un `job` en PocketBase con el
   prompt, el idioma, la duración, el look y el modo visual (`motion`, `motion_stock`; `motion_ai` y
   `motion_stock_ai` aún no existen).
2. **Worker** (`apps/worker/src/pipeline/produce.ts`). Toma el job y sigue las fases. Cada fase deja progreso
   en el video y puede pausar para revisión (gates `script`, `assets`, `scene_images`, `clips`…); al aprobar,
   la web reencola el job con `resume_from` (`start`, `assets`, `tts`, `captions`, `scene`).
3. **Guion.** `script.ts` (stock) o `script-motion.ts` (100 % código) piden el guion al LLM por OpenRouter.
   En `motion`, el modelo elige un tipo de escena y sus datos por escena; `normalizeMotionScene` los sanea
   y `shapeMotionScenes` impone la forma (apertura `title`, cierre `cta`, variedad de tipos).
4. **Medios.** Stock (`stock.ts`: búsqueda y descarga de clips, segundo clip solo si la narración es larga,
   ver `broll.ts`) o imágenes subidas por el cliente (con descripción por visión en `image-notes.ts`).
5. **Voz y tiempos.** `tts.ts` genera la locución con ElevenLabs y los tiempos por palabra; de ahí salen la
   duración de cada escena y los subtítulos (`groupCaptions`, `Caption.words`).
6. **Render.** `voice-render.ts` arma las props y `render.ts` lanza Remotion (`renderAgcVideo`). Corre en un
   proceso hijo con límites de tiempo y memoria (`isolated.ts`, `render-child.ts`; variables
   `RENDER_ISOLATED`, `RENDER_MAX_RSS_MB`, `RENDER_MAX_HEAP_MB`) y con un solo render a la vez por worker
   (`withRenderSlot`). ffmpeg (`assemble.ts`) queda para los modos sin Remotion y como fallback.
7. **Salida.** El MP4 sube a PocketBase junto con el manifest, los créditos y la métrica de render
   (`render_metrics`, consultable con `npm run render:stats -w @agc/worker`).

### Dónde vive cada cosa

| Qué | Dónde |
|---|---|
| Esquemas, looks, tipos de escena, revisión | `packages/shared/src` (`looks.ts`, `templates.ts`, `review.ts`, `scene-fields.ts`) |
| Composiciones y escenas de Remotion | `packages/remotion/src` (`compositions/NewsVideo.tsx`, `layers/`, `scenes/`) |
| Transiciones, movimiento, tipografías | `transitions.ts`, `motion.ts`, `fonts.ts` |
| Layout (posiciones, márgenes) | `packages/remotion/src/layout.ts` (se ajusta a mano) |
| Pipeline | `apps/worker/src/pipeline` |
| Revisión y formularios | `apps/web/src/components` (`ScriptReviewForm`, `SceneDataEditor`…) |

### Pruebas y verificación

- `npm run typecheck` y `npm test` en la raíz (worker + remotion).
- Un still de una composición: `npx remotion still src/index.ts AgcVertical salida.png --frame=40 --props=props.json --public-dir=<carpeta>` desde `packages/remotion`.
- `npm run gallery:render -w @agc/worker` regenera las vistas previas de la galería (`apps/web/public/gallery`).
- `npm run gallery:check -w @agc/worker` compara renders nuevos con la galería guardada: es la prueba visual de
  regresión. Si un cambio visual es intencionado, regenera la galería y súbela con el cambio.
- `npm run bench:render -w @agc/worker -- --props bench/motion-vertical.json --runs 3` mide tiempo y memoria del render.

## 2. Crear un look (plantilla) nuevo

Un look es una entrada de `VIDEO_LOOK_CATALOG` en `packages/shared/src/looks.ts`. Se usa `peach` («Durazno y
acero») como ejemplo: fondo arena, bloques de color, tipografía condensada.

1. **Clave.** Añade la clave a `VIDEO_LOOK_KEYS` (arriba del archivo). Sin esto el esquema la rechaza.
2. **Entrada del catálogo.** Copia la de `peach` y cambia:
   - `key`, `label`, `note` (la nota se ve en la galería y en el selector).
   - Ritmo: `transition` (`cut`, `dissolve`, `dip`, `slide`, `wipe`, `zoom`, `flip`, `clock`, `iris`),
     `transitionSec` y, opcional, `transitionPool` para alternar entradas; `kenBurns`, `clipSec`, `broll`.
   - Carácter de movimiento: `motion` (`crisp`, `smooth`, `lively`; sin valor, el estándar).
   - Acabado: `grade` (contraste, saturación, brillo, temperatura), `vignette`, `grain`, `vignettePulse`, `scrim`.
   - Títulos sobre el video: `titleStyle` (`lower-third`, `headline`, `whisper`, `none`) y `sceneTitles`.
   - `accent`: el color de acento.
   - `scriptTitleHint`, `scriptLabelHint`, `scriptVisualHint`: guían al LLM al escribir.
3. **Superficie (`surface`).** Es lo que dibujan las escenas gráficas:
   - `tone` (`light`/`dark`), `bg`, `ink`, `style` (`glow`, `grid`, `flat`), `accent2`.
   - `display`: tipografía (`sans`, `condensed`, `serif`, `geometric`, `elegant`, `mono`, `grotesk`). Las fuentes
     se definen en `packages/remotion/src/fonts.ts`; una nueva necesita su entrada en `DEFS` (carga, pila de
     respaldo, mayúsculas, escala de subtítulos) y añadirla al tipo `display` de `looks.ts`.
   - `radius`, `card` (`tint`, `solid`, `outline`) y `motif` (`none`, `rings`, `circles`, `rule`, `diagonal`,
     `frame`, `dots`; los motivos se dibujan en `scenes/Backdrop.tsx`).
4. **Comprueba el contraste.** Con `tone: 'light'` la tinta debe ser oscura; las escenas sobre foto fuerzan
   texto claro con velo, así que no necesitan variante.
5. **Galería.** `npm run gallery:render -w @agc/worker` y revisa las imágenes del look nuevo en
   `apps/web/public/gallery/<key>/` (y `h/` para horizontal). Los otros looks no deben cambiar: lo confirma
   `gallery:check` antes de regenerar.
6. **Pruebas.** Si el look define transiciones, preset o motivos propios, extiende
   `apps/worker/src/look-transitions.test.ts`.
7. **Documenta.** Fila en el registro de cambios de `agc.md`.

No hace falta tocar la web: los selectores (`VideoLookEditor`, creación de proyecto, MCP `list_looks`)
leen el catálogo. Para looks hechos por un cliente existe otra vía: **looks propios por cuenta**
(`custom-looks.ts`, colección `custom_looks`), que guardan un tema (colores, fondo, tipografía) extraído de
una imagen de referencia, sin tocar el código.

## 3. Añadir un tipo de escena nuevo

Ejemplo de referencia: `highlight` (tarjeta de texto con frases subrayadas).

1. **Catálogo.** `SCENE_TYPES` y `SCENE_TYPE_CATALOG` en `packages/shared/src/templates.ts` (etiqueta,
   nota, `media`: `required`, `optional` o `none`, e `implemented: true` al terminar).
2. **Tipo en Remotion.** Añade el nombre a `MotionSceneType` en `packages/remotion/src/types.ts`.
3. **Componente.** En `packages/remotion/src/scenes/` (`ContentScenes`, `DataScenes`, `RichScenes`…), usando
   `Frame`, `cardStyle(look)`, `displayFamily(look)` y `revealStyle` de `parts.tsx`/`motion.ts` para heredar
   tipografía, tarjetas y movimiento del look. Regístralo en `REGISTRY` (`ContentScenes.tsx`).
4. **Campos del editor.** Entrada en `SCENE_FIELDS` (`packages/shared/src/scene-fields.ts`): un campo por dato.
5. **Planificador.** En `apps/worker/src/pipeline/script-motion.ts`: una línea en `SCENE_TYPE_DOCS` (qué datos
   espera y cuándo usarlo), la rama de saneado en `normalizeBase` (con caída a `title` si faltan datos) y, si
   admite foto de fondo, `BACKGROUND_SCENE_TYPES`.
6. **Galería.** Una muestra en `GALLERY_SAMPLES` (`apps/worker/src/gallery/render.ts`) y regenera.
7. **Pruebas.** Normalización en `script-motion.test.ts`, conversión de campos en `scene-fields.test.ts`.

## 3b. Video con grabación propia (9.6)

Tipo de video `recording`. Requiere la migración `pocketbase/migrations/019_recording_kind.js` (nuevo `kind` y
uploads de hasta 500 MB con mp4/mov/webm); sin ella el formulario falla al crear el video.

1. **Subida.** Pestaña «Mi grabación» → `POST /api/videos/create-recording` (tope de 300 MB en la web) guarda el
   archivo en `uploads` y `enqueueRecording` crea el video y el job `produce_recording`.
2. **Worker** (`produce-recording.ts`). Descarga por streaming, normaliza a H.264 + AAC a 24 fps y ≤ 1080 px,
   extrae el audio, transcribe con Scribe (`transcribeRecording`), pide los gráficos al LLM (`planOverlays`) y guarda
   el borrador (`recordingDraftSchema`: palabras, `overlays`, `segments`). Se pausa en el gate `overlays`.
3. **Revisión** (`RecordingReviewForm`). Línea de tiempo con gráficos y tramos de modo (`full`, `window`,
   `graphic`), editables; el borrador viaja entero como JSON y se limpia al largo real (`cleanRecordingDraft`).
4. **Render** (`render-overlay.ts`, composición `AgcOverlays*`). Al aprobar, el job vuelve con `resume_from: render`
   (repite la descarga y la normalización: el directorio de trabajo no se conserva entre pausas), construye las
   cuñas de subtítulo con palabra activa (`recording-captions.ts`) y renderiza. El audio es el de la grabación.

## 4. Límites conocidos

- El flujo de grabaciones (9.6) no se ha probado con una grabación real, Scribe ni la migración 019 aplicada; los tramos de modo los propone una regla (`proposeSegments`: ventana para lista, gráfica, comparativa, línea de tiempo, terminal, resaltado y diálogo; solo gráfico para frase, cita, texto cinético y título de ≥ 2 s), no el LLM, y no hay seguimiento de cabeza (9.3).
- `motion_ai` (cambio #77) funciona como `motion` y, tras el guión, genera con el modelo de imagen hasta `MAX_AI_SCENES` (4) fondos `data.bg` para escenas que admiten foto de fondo (`BACKGROUND_SCENE_TYPES`), con mezcla `soft-light`; si una falla, esa escena queda sin foto. `motion_stock_ai` no existe todavía.
- El flujo completo con LLM, ElevenLabs y PocketBase reales solo lo ha probado el usuario; los cambios
  recientes de movimiento, grano y cortes se verificaron con stills y pruebas unitarias.
- El requemado con ffmpeg no soporta la tipografía de los looks.
