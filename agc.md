# AGC — Plan de mejora de video: animación, plantillas y modos de generación

## 1. Estado real del proyecto (verificado en el código)

> **Corrección:** una versión anterior de este plan decía que Remotion estaba dormido. Es falso. Desde el commit `712205b` (looks editoriales) Remotion es el montaje **por defecto** de los videos de stock, y ffmpeg es el fallback.

| Pieza | Dónde | Qué hace hoy |
|---|---|---|
| Composición Remotion | `packages/remotion/src/compositions/NewsVideo.tsx` | Escenas con clip de stock (A/B) o imagen con Ken Burns, grade, scrim, viñeta, título (lower-third / headline / whisper), subtítulos, logo, franja de contacto, bumpers. |
| Composición de posts | `packages/remotion/src/compositions/PostCard.tsx` | Imagen fija para carruseles (6 layouts × 4 paletas en `social-layouts.ts`). |
| Looks de video | `packages/shared/src/looks.ts` | 5 looks (`news`, `social`, `cinematic`, `corporate`, `minimal`). Son **parámetros** (transición, Ken Burns, grade, viñeta, scrim, título), no plantillas distintas. |
| Selección de montaje | `apps/worker/src/pipeline/voice-render.ts:85` | `designed = kind === 'stock_video' && assemble !== 'ffmpeg'` → Remotion solo para `stock_video`. |
| ffmpeg | `apps/worker/src/pipeline/assemble.ts` | Concat + bumpers + logo + subtítulos. Se usa para `ai_video`, `real_estate`, presenter y como fallback. |
| Fallback automático | `apps/worker/src/index.ts:230`, `pipeline/common.ts:490` | Si el render se queda sin progreso (watchdog), el job se reintenta con `assemble: 'ffmpeg'`. |
| Tipos de proyecto | `packages/shared/src/schemas.ts`, `jobs.ts` | `stock_video`, `ai_video`, `real_estate`, `social_post` (+ movimiento `presenter`). |
| Estilos de IA | `packages/shared/src/styles.ts` | `STYLE_CATALOG` (arcilla, hiperrealista…): candados de prompt para stills de IA. |

**Por qué se siente plano** (aún con los looks):
- No hay `spring()` en toda la composición; el movimiento es lineal con `interpolate`.
- Las transiciones se limitan a `cut`, `dissolve` y `dip`.
- Todo video es "clip de fondo + overlays". No existe ninguna escena que sea **solo gráfica** (cifras, listas, citas, comparativas).
- Los looks cambian parámetros, no estructura: dos looks distintos tienen la misma anatomía.
- Con IA no hay opción barata, y con stock no siempre hay material útil o necesario.

**"Hyperframes"** no existe en el repo; se asume que se refiere a Remotion.

## 2. Objetivos

1. **Animación y ritmo:** que el video se sienta editado (transiciones reales, spring, cortes con ritmo).
2. **Plantillas:** un catálogo grande de líneas gráficas elegibles por el usuario.
3. **Cuatro modos de generación**, hoy solo existen los que usan video:

| Modo | Visuales | Costo | Cuándo |
|---|---|---|---|
| `motion` | 100 % código Remotion (tipografía, formas, iconos, datos, imágenes subidas) | Mínimo | Explicativos, cifras, listas, contenido barato y masivo |
| `motion + stock` | Remotion + clips de stock | Bajo | Noticias, corporativo |
| `motion + ia` | Remotion + clips/imágenes de IA | Alto | Piezas cinematográficas o conceptuales |
| `motion + stock + ia` | Los tres, decidido por escena | Variable | Máxima calidad, con tope de costo |

4. **Estabilidad:** sin cuelgues de render.

## 3. Alcance

**Dentro:** componentes Remotion, animación, plantillas, esquema de datos, planificador de escenas, previews en el selector, estabilidad de render.

**Fuera:** el ajuste fino de layout. Lo hace Sergio a mano. Por eso cada plantilla debe concentrar posiciones, tamaños y márgenes en **un archivo de tokens por plantilla**, fácil de retocar sin tocar la lógica de animación.

## 4. Diseño propuesto: plantillas como sistema

### 4.1 Tres ejes independientes

Hoy "qué se ve" y "de dónde sale el material" van mezclados en `kind` + `videoLook`. Se separan:

1. **Plantilla** (línea gráfica): tokens de tema, lenguaje de movimiento, transiciones, estilo de bumper, de subtítulos y de títulos.
2. **Tipo de escena** (layout de la escena): título, cifra grande, lista, cita, comparativa, gráfica, pantalla dividida, plano con lower-third, cierre/CTA…
3. **Fuente de media por escena**: `none` | `stock` | `ai` | `image`.

Una escena = `{ tipo, fuente de media, datos }`. La plantilla decide **cómo se ve**; el planificador decide **qué escenas hay y de dónde sale el fondo**.

### 4.2 Anatomía de una plantilla

- **Tokens:** paleta, tipografías, espaciados, radios, y los valores de layout (retocables a mano).
- **Movimiento:** curvas de spring (suave, enérgico, editorial), duraciones, stagger.
- **Biblioteca de escenas:** cada tipo de escena es un componente que acepta media opcional de fondo. Con `fuente = none` usa fondo generado por código (degradados, formas, patrones, grano); con media, la trata (scrim, grade, máscara).
- **Transiciones:** conjunto propio (wipe, slide, flip, clock-wipe, formas animadas).
- **Bumpers, subtítulos, lower-third** con la identidad de la plantilla (heredan color y logo de marca).

### 4.3 Qué cambia en el código (a alto nivel)

- `NewsVideo.tsx` (865 líneas) se descompone: capas reutilizables (grade, scrim, subtítulos, logo) y escenas como componentes separados. Hoy es un solo archivo.
- `VideoLook` evoluciona a `Template`: los 5 looks actuales pasan a ser plantillas base y se conserva compatibilidad con proyectos existentes.
- `script.ts` (generación con LLM) deja de producir solo narración + query de stock: produce escenas estructuradas (`tipo` + datos: cifra, bullets, cita…) y una sugerencia de fuente de media.
- Nuevo campo de proyecto (p. ej. `visualMode`: `motion` | `motion_stock` | `motion_ai` | `motion_stock_ai`) que **reemplaza el acoplamiento** entre `kind` y el montaje. `voice-render.ts` deja de decidir Remotion solo para `stock_video`.
- Catálogo de plantillas en `packages/shared` (mismo patrón que `VIDEO_LOOK_CATALOG` y `SOCIAL_LAYOUT_CATALOG`), validado con zod.
- Imagen/clip por escena reutiliza lo que ya existe: `stock.ts`, `images.ts`, `produce-ai.ts`, y `chromeSafeMp4` para que Chrome no se trabe con clips de IA.

### 4.4 Cómo se mantiene barato

- **Modo `motion` no descarga ni decodifica video:** menos costo, más rápido, y menos riesgo de cuelgue (los cuelgues históricos vienen de decodificar clips en Chrome). Es el mejor candidato para validar la infraestructura.
- **Fuentes gratis sin IA:** iconos (SVG), gráficas y datos dibujados por código, mapas simples, formas animadas, imágenes que sube el usuario, fotos de stock (no video).
- **Planificador con presupuesto:** el usuario fija un tope (p. ej. máx. N escenas de IA); el planificador asigna IA solo a escenas donde aporta y usa stock o gráficos en el resto. Se muestra una **estimación de costo por modo** antes de generar (`quotas.ts` ya existe).

### 4.5 Catálogo grande

Se construye por crecimiento, no de golpe. Meta inicial:

- **~6 plantillas** (primer corte): Noticiero, Corporativo limpio, Editorial/revista, Social impactante (vertical), Cinemático, Minimal. Más adelante: Explainer/infografía, Datos y cifras, Inmobiliario, Retro/papel, Tech/neón, Dibujado a mano.
- **~12 tipos de escena** reutilizables entre plantillas (título, cifra, lista, cita, comparativa, gráfica, split, lower-third, texto cinético, galería, línea de tiempo, cierre/CTA).
- Cada plantilla nueva reutiliza escenas y solo aporta tokens, movimiento y transiciones, para que crecer el catálogo sea barato.

### 4.6 Selección en la UI

- Selector de plantilla en el flujo de creación y en la revisión del guion (ya existe `VideoLookEditor.tsx` como base).
- **Previews reales:** miniaturas o loops pre-renderizados de cada plantilla, y/o `@remotion/player` para mostrar la plantilla en vivo con el texto del usuario.
- Selector del modo de generación con el costo estimado visible.

### 4.7 Presentador (talking head) con motion graphics — a futuro

**Qué se quiere:** videos como el Short de referencia (<https://youtube.com/shorts/V0PzEBcnAdk>): la grabación de una persona hablando a cámara, con motion graphics animados **encima de su cabeza** y alrededor, sincronizados con lo que dice. Lo difícil de resolver son esos gráficos: dónde ponerlos, cuándo y cómo hacer que parezcan parte de la escena.

> Ya se desglosó la referencia completa a partir de la grabación de pantalla que compartió Sergio (ver "Desglose del video completo" más abajo, cambio #13). Faltan 3–5 referencias más para generalizar.

**Decisiones ya tomadas por Sergio**
- **La grabación la sube el usuario** (no se graba dentro de la app).
- **Los gráficos pasan detrás de la persona** hasta cierto momento del video, y en otros momentos también se ve el fondo real de la grabación. Habrá modos de composición que cambian en el tiempo.
- **Todo se procesa en el servidor propio de Sergio**: la segmentación y el seguimiento corren en su infraestructura, sin servicios externos de visión. Eso simplifica la privacidad.

**Lo que se ve en el fotograma de referencia** (vertical 9:16; la interfaz de YouTube —corazón, comentarios, "Save", barra inferior— no es parte del video):
- Fondo **claro** que sustituye al de la grabación.
- Palabra grande en tipografía gruesa ("People") **justo encima de la cabeza**, y otra repetida arriba a la izquierda.
- Una **tarjeta tipo interfaz** (esquinas redondeadas, borde interior, sombra) con texto en varias líneas, entre los dos titulares. Parece estar a mitad de una animación de entrada o salida.
- El fondo **real** de la grabación solo se ve dentro de una **ventana con borde superior curvo** en la parte baja; el **pelo y la cabeza sobresalen por encima de esa ventana**, sobre el fondo claro. Esto es lo que exige una máscara de persona precisa: no basta con poner gráficos delante.
- Zona inferior ocupada por la interfaz de la plataforma, así que subtítulos y gráficos clave deben evitarla.

**Desglose del video completo** (grabación de pantalla de 35.5 s, vertical, ~13 cambios de modo; tiempos aproximados, muestreo cada 0,5 s)

Estructura narrativa: gancho → explicación → tres "funciones" numeradas ("THE FIRST", "THE SECOND", "THE THIRD") → cierre que **enlaza con el inicio** (el último fotograma repite el primero, pensado para loop).

| Segundo | Modo | Qué se ve |
|---|---|---|
| 0–1,5 | `window` claro | Titular en dos líneas arriba ("People are hacking" + "Claude Code" en caja coral con serif cursiva), tarjeta oscura tipo terminal con texto, subtítulo de una palabra sobre la cabeza |
| 1,5–4 | gráfico puro oscuro | Tarjeta de terminal a pantalla casi completa (comando que se "escribe", contador de costo $0,00 → $2,57), subtítulo serif cursiva en mayúsculas |
| 4–5 | gráfico puro claro | Captura de un tuit que entra desenfocada, con una frase resaltada en azul |
| 5–6 | `full` | Cara a pantalla completa, subtítulo serif cursiva con palabra clave en sans gruesa debajo ("called" + **mods**) |
| 6–8 | `window` claro | Tarjeta de código que se escribe línea a línea, subtítulo sans gruesa en minúsculas |
| 8–10 | `full` | Cara a pantalla completa con subtítulos de 1–2 palabras |
| 10–11,5 | gráfico puro claro | Tarjeta "icono de app" (cuadrado blanco redondeado con icono coral) y rótulo "THE FIRST / CACHE KEEPER" |
| 11,5–14 | gráfico puro oscuro | Tarjeta terminal con borde que brilla; entra otra tarjeta con la frase que se resalta con desenfoque del resto |
| 14–16,5 | `window` oscuro | Tarjeta de terminal arriba, cara abajo; "500K" en naranja cursiva dentro del subtítulo |
| 16,5–18 | gráfico puro claro | Cifra enorme "$3.30" en serif con degradado coral, que cruza la pantalla |
| 18–20 | gráfico puro claro | Terminal con líneas que aparecen; "keep-warm ping sent · cache stays hot" |
| 20–21 | gráfico puro claro | Tarjeta icono con anillo de progreso "72%"; rótulo "THE SECOND GOAL" |
| 21–24 | `window` claro | Tarjeta "1 of 4 tasks · 14%" con barra de progreso que se llena y marco naranja que se dibuja alrededor |
| 24–26 | gráfico + cara | Cifra "~223 / ~250 of my last 1,000 prompts" (contador) encima de la tarjeta de progreso |
| 26–28 | gráfico puro claro | Tarjeta icono (escudo) "THE THIRD COLLISION GUARD" |
| 28–30 | `window` claro | Tarjetas de prompt con texto resaltado y marco naranja que se dibuja |
| 30–31 | gráfico puro oscuro | Diálogo "Another open chat edited…" con tres opciones; "OVERWRITING OTHER'S FILES" |
| 31–35,5 | `full` | Cara a pantalla completa; cierre y vuelta al inicio |

**Lo que revela el desglose (cambia el diseño)**
- **Ritmo:** cada modo dura de 1,5 a 5 s y casi nunca se repite dos veces seguidas; alterna `window`, gráfico puro y `full`. Una escena nueva cada ~2,5 s de media. El subtítulo cambia cada ~0,4 s (1 a 3 palabras).
- **La máscara de persona solo hace falta en `window`**: es donde la cabeza sobresale de la ventana de fondo real. En `full` y en los gráficos puros no se usa. Casi nunca hay un gráfico que la persona "tape" por detrás, así que el efecto de profundidad es más pequeño de lo que se pensaba, pero sigue siendo imprescindible para que la cabeza sobresalga de forma limpia.
- **Dos mundos de color**, claro (casi blanco con degradado suave) y oscuro (casi negro), que alternan por sección. El gráfico puro **no muestra a la persona**: mientras tanto solo se oye su voz, por eso hay que cortar el video sin perder el audio.
- **Tres estilos de subtítulo que dependen del modo:** (1) sans gruesa en minúsculas sobre `window` claro; (2) serif cursiva en mayúsculas sobre gráfico puro, con degradado coral en los números; (3) sobre `full`, serif cursiva en minúsculas y la palabra clave en sans gruesa apilada. En todos se muestra una sola palabra o grupo corto, centrado, justo sobre la zona de la interfaz de la plataforma.
- **Paleta:** coral (#D4624A aprox.) como acento principal, cian/azul para progreso y resaltados, naranja para marcos y cifras destacadas, verde menta en el texto de terminal. Fondos casi blancos y casi negros.
- **Elementos gráficos recurrentes** (ninguno depende de la persona, todos se pueden hacer por código): tarjeta de terminal/código con texto que se escribe y borde que brilla; tarjeta "icono de app" con rótulo de capítulo; captura de tuit/documento con frase resaltada; anillo y barra de progreso; cifra enorme con contador; marco naranja que se dibuja alrededor de un texto; diálogo con opciones; resaltado de texto con desenfoque del resto.
- **Zona segura:** el subtítulo y las tarjetas se mantienen entre el borde superior (a ~8 % de la altura) y la fila de botones de la plataforma (parte inferior ~22 %); la cara en `window` ocupa el tercio inferior.

**Lo que ya existe en el repo:** el presentador con avatar de IA (`produce-presenter.ts`, modelo `heygen/avatar-iv`) ya produce un video de una persona hablando. **No existe** transcripción con tiempos por palabra, detección de cara ni segmentación de persona. El mismo sistema de overlays serviría tanto para una grabación real como para el avatar.

**Idea de solución, por capas (de menos a más ambiciosa):**

1. **Línea de tiempo de overlays** (`OverlaySpec`): lista de momentos `{inicio, fin, tipo, texto/datos, ancla, delante|detrás}` que Remotion dibuja sobre cualquier video base. Reutiliza los tipos de escena ya hechos (título, cifra, lista, cita, kinetic…) en versión "overlay" más pequeña. Ya da valor aunque los gráficos queden en una zona fija.
2. **Transcripción con tiempos por palabra** (p. ej. ElevenLabs speech-to-text o Whisper): permite disparar cada gráfico en la palabra exacta y hacer subtítulos con la palabra activa resaltada (`@remotion/captions` ya está instalado en el repo).
3. **Seguimiento de cabeza** (detección de cara por fotograma, suavizada): da la caja de la cabeza para anclar gráficos "encima de la cabeza", con reglas de seguridad (si la cabeza está pegada al borde superior, pasar a un costado; no invadir la zona de subtítulos ni la interfaz de la plataforma).
4. **Máscara de la persona** (segmentación de video): permite poner gráficos **detrás** de la persona (efecto de profundidad) y que ella los "tape". En Remotion se resolvería con una segunda capa de video como máscara o con un video con canal alfa pre-renderizado; hay que validar cuál es estable en el render.
5. **Planificador con LLM:** a partir de la transcripción y la pista de cabeza propone los overlays (qué palabra clave merece gráfico, de qué tipo y dónde). El usuario los revisa en una línea de tiempo editable.

**Capas del render (de atrás hacia adelante):** fondo (color claro, degradado o el propio video desenfocado) → gráficos "detrás" (titulares, tarjetas) → **ventana de fondo real** (el video original recortado por una forma, p. ej. arco) → **persona recortada con la máscara** (sobresale de la ventana) → gráficos "delante" → subtítulos por palabra → logo y bumpers.

**Modos de composición que cambian en el tiempo** (por segmento de la línea de tiempo): `full` (video completo a pantalla completa), `window` (ventana de fondo real + persona recortada sobre fondo de color), `cutout` (persona recortada sobre fondo de color sin ventana). La transición entre modos es una animación (la ventana crece o se cierra, el fondo cambia).

**Riesgos propios:** calidad de la máscara en pelo y bordes; costo de cómputo de segmentar cada fotograma (puede requerir GPU o un servicio externo); temblor de la caja de cabeza (hay que suavizar); privacidad (se procesan caras: no guardar pistas ni máscaras más allá del job, y avisar del uso); zonas seguras de Shorts/Reels/TikTok.

## 5. Roadmap

**Avance (actualizado tras el cambio #53):**

| Fase | Estado | Resumen |
|---|---|---|
| 0 Línea base | Pendiente | Necesita renders de proyectos reales |
| 1 Render confiable | En curso | Hecho: reintento de Remotion (#14). Falta aislamiento y Chrome fijo; métricas persistentes en #29 |
| 2 Transiciones y cortes | Casi lista | `slide`/`wipe`/`zoom`/crossfade hechos; faltan flip, clock-wipe y ritmo de corte |
| 3 Animación con spring | Casi lista | Spring y ease en todas las capas; falta texto cinético en títulos y Ken Burns variado |
| 4 Fundamentos de plantillas | Hecha (salvo 2 pendientes) | Contrato, refactor, tokens de layout y `visualMode`; looks con fondo y tinta propios (#15); falta tipografía, tarjetas y movimiento por plantilla |
| 5 Modo 100 % Remotion | En curso | 15 tipos de escena (4 nuevos en #18; `split` y `gallery` en #20, sin subida de imágenes todavía), planificador y flujo de producción en código; sin probar con servicios reales |
| 6 Modos híbridos | Pendiente | |
| 7 Catálogo y selector | En curso | Selector de tipo de video en web y MCP (#17); faltan vista previa y selector de plantilla |
| 8 Profundidad y consolidación | Pendiente | |
| 9 Presentador con motion graphics | Futura | Diseño en 4.7 con la referencia ya desglosada (9.0 hecho); arrancar cuando el proyecto lo amerite |

### Fase 0 — Línea base
- [ ] Elegir 3 jobs reales de referencia (horizontal, vertical, con y sin bumper) y renderizarlos hoy.
- [ ] Registrar tiempo, éxito y tasa de fallback a ffmpeg.
- [ ] Criterios de éxito: 0 cuelgues en N renders seguidos, tiempo aceptable, aprobación visual de Sergio.
- [x] Script de medición: `npm run bench:render -w @agc/worker -- --props bench/motion-vertical.json --runs 3` renderiza un props JSON N veces con los mismos ajustes del worker y guarda tiempo, fotogramas por segundo, memoria del proceso y fallos en `apps/worker/bench/results.json` (cambio #27). Props de ejemplo de 44 s en vertical y horizontal. Mide solo el render, no la voz ni las APIs; la memoria no incluye a Chrome.
- [ ] Definir los números de referencia: tiempo máximo por minuto de video y por orientación, y memoria máxima del worker.

### Fase 1 — Render confiable
- [ ] Aislar el render en proceso/contenedor con límites de tiempo y memoria (hoy el watchdog existe, pero reintenta solo cambiando a ffmpeg).
- [x] Reintento de Remotion antes de caer a ffmpeg (2 intentos en `voice-render.ts`; un corte del job no se reintenta; en modo 100 % Remotion, si fallan los dos, el job falla en vez de caer a ffmpeg).
- [~] Fijar Chrome Headless Shell y `chromiumOptions`; limitar `concurrency`: ya estaban `concurrency: 1`, un hilo de vídeo, caché de 128 MB, Chrome en un solo proceso y `REMOTION_CHROME_EXECUTABLE` opcional. Falta decidir qué binario de Chrome se fija en el servidor y documentarlo.
- [ ] Evaluar render por segmentos.
- [x] Métricas por render (motor, intentos, fallback, segundos, MB, escenas) guardadas en la colección `render_metrics` (migración 018, `recordRenderMetric` y `renderStats` en `packages/shared/src/render-metrics.ts`). Es best-effort: sin la migración solo avisa en el log. Se consulta con `npm run render:stats -w @agc/worker -- --days 7` (cambio #30); falta un panel en la web. Cambio #29.
- [x] Comprobar al arrancar el worker que ffmpeg existe, que el Chrome fijado por variable es ejecutable y que hay disco libre (`apps/worker/src/preflight.ts`; error si falta ffmpeg, el Chrome fijado o hay menos de 512 MB; aviso si quedan menos de 2 GB o no hay Chrome fijado). Cambio #28.
- [x] Limpiar carpetas de trabajo viejas: `cleanup.ts` borra las de `/tmp/agc-work` con más de 6 h (`WORK_DIR_MAX_AGE_HOURS`) al arrancar y cada hora. El bundle de Remotion es una sola carpeta que se reemplaza en cada render, así que no se acumula. Cambio #31.
- [x] Un solo render de Remotion a la vez por worker (`withRenderSlot` en `render.ts`; cambio #28). Cubre el video y las placas sociales; el job avisa cada 15 s mientras espera turno.
- [x] Modo guiado para `motion`: pausa tras el guión (gate `script`); en la revisión se edita por escena el tipo, el rótulo y los datos (JSON), y al aprobar el worker sanea los datos (cifra sin valor o lista de un ítem caen a título; split/gallery se respetan) antes de la voz. Cambio #32. La edición con campos por tipo llegó en el cambio #48 (split y gallery siguen con JSON).

### Fase 2 — Transiciones y cortes
- [x] Transiciones reales entre escenas, sin depender de `@remotion/transitions`: la escena entrante cubre la cola visual de la anterior (video continúa, sin audio), así el audio y los subtítulos **no se desfasan**.
- [x] Nuevas transiciones: `slide` (con parallax de la escena saliente), `wipe`, `zoom`; `dissolve` pasó de "fade por negro" a crossfade real. `dip` y `cut` se conservan.
- [x] Looks retocados: `news` → wipe 0.22 s, `social` → slide 0.3 s, `cinematic` → crossfade 0.5 s (sin cambio de parámetros), `corporate` → dip, `minimal` → cut.
- [x] Más transiciones: `flip` (giro 3D), `clock` (barrido de reloj con máscara cónica) e `iris` (círculo que crece). Cambio #40. Quedan otras formas animadas (persianas, mosaico).
- [ ] Ritmo: 2 clips por línea narrada en frases largas; duración de plano según contenido.
- [~] La cola de video con `trimBefore` se probó en la demo con un clip de ejemplo de Remotion; falta probarla con clips reales de stock.
- [~] Una sola transición por look: ahora un look puede tener `transitionPool` y sus escenas alternan transiciones en orden (`peach`: empuje/iris/giro; `editorial`: barrido/reloj/iris); los demás looks no cambian. Cambio #40. Falta elegir por tipo de escena (gráfica→plano disuelve), que solo importará con los modos híbridos de la Fase 6.
- [ ] Cortes guiados por la voz: partir un plano largo en cuanto cambie la idea, usando los tiempos de palabra.

### Fase 3 — Animación con spring
- [x] Reemplazar `interpolate` lineal por `spring()` en título, logo, bumpers, subtítulos (`packages/remotion/src/motion.ts` + `NewsVideo.tsx`; no cambia posiciones ni duraciones).
- [x] Ken Burns con ease in-out en vez de lineal.
- [x] Texto cinético palabra por palabra en los títulos de video (`headline`, `whisper` y `lower-third`): cambio #52.
- [x] Ken Burns variado por escena: cada escena tiene su punto focal (6 posiciones entre 35 y 65 %), velocidad (0,8 a 1,25 veces), dirección de deriva y alterna acercar/alejar; el desplazamiento nace del propio zoom, así que nunca destapa bordes. Cambio #50.
- [x] Palabra activa resaltada en los subtítulos: la palabra que se dice va en el acento del look con un salto breve, las dichas en blanco y las que faltan atenuadas (cambio #34). Se apaga desde el editor de subtítulos. Falta resaltar también en el requemado con ffmpeg y en las placas.
- [x] Presets de movimiento por look: `motion` en el look (`crisp` seco, `smooth` suave, `lively` con rebote; sin valor = estándar). news y minimal `crisp`, social `lively`, cinematic y corporate `smooth`; peach y editorial siguen estándar. Cambio #51.

### Fase 4 — Fundamentos de plantillas
- [x] Definir esquema `Template` y `Scene` (tipo + media + datos) en `packages/shared/src/templates.ts`: 4 modos (`visualMode`), 4 fuentes de media, 12 tipos de escena (10 implementados: `footage`, `title`, `stat`, `list`, `quote`, `cta`, `compare`, `chart`, `timeline`, `kinetic`; faltan `split` y `gallery`, que necesitan media), validación escena↔modo y las 5 plantillas iniciales derivadas de los looks. Ya lo consumen `produce.ts` y `voice-render.ts`.
- [x] Descomponer `NewsVideo.tsx` (981 líneas) en módulos: `types.ts`, `look.ts`, `transitions.ts`, `util.ts` y `layers/` (`SceneLayer`, `Footage`, `Overlays`, `TitleCard`, `Captions`, `BumperCard`). Verificado pixel a pixel contra el render anterior. Falta convertir las escenas en tipos de escena intercambiables.
- [x] Tokens de layout en `packages/remotion/src/layout.ts` (horizontal y vertical): logo, contacto, subtítulos, letterbox, títulos de escena, headline, whisper, lower-third y bumpers. Las capas ya no tienen valores de posición/tamaño propios. Pendiente: un archivo de tokens **por plantilla** (hoy hay uno por orientación, compartido por todos los looks).
- [~] Migrar los 5 looks actuales a plantillas sin romper proyectos existentes: `TEMPLATE_CATALOG` ya los lista como plantillas. Identidad propia en curso: cada look define su `surface` (claro/oscuro, fondo, tinta y estilo de fondo `glow`/`grid`/`flat`) y lo usan las escenas gráficas (cambio #15). Tipografía y formas ya propias (cambios #41 y #43); falta movimiento por plantilla.
- [x] Campo `visualMode` (solo `stock_video` por ahora) y desacople parcial de `kind` en `voice-render.ts` vía `usesRemotionAssembly`. Están habilitados `motion_stock` y `motion`; `motion_ai` y `motion_stock_ai` se rechazan al crear con un mensaje claro hasta que existan. Pendiente: extenderlo a `ai_video`/`real_estate`/presenter cuando haya modo `motion_ai`.
- [~] Tipografía propia para los looks `news` (Playfair Display), `social` (Poppins), `cinematic` (Cormorant Garamond en mayúsculas), `corporate` (Space Grotesk) y `minimal` (Space Mono); cambio #41. Formas propias en el cambio #43.
- [x] Subtítulos con la tipografía del look: nueva opción «Como el look» (`captionLook.font = 'look'`), ahora la de por defecto; el editor sigue permitiendo sans, serif o mono. Ajusta mayúsculas, peso y tamaño por familia. El requemado con ffmpeg no puede y usa sans. Cambio #42.
- [ ] Guía "cómo crear una plantilla nueva" con el ejemplo de `peach`.

### Fase 5 — Modo 100 % Remotion (`motion`) — piloto
- [x] Planificador del modo `motion`: `apps/worker/src/pipeline/script-motion.ts` (`writeMotionScript`) pide al LLM el tipo y los datos de cada escena (`title`, `stat`, `list`, `quote`, `cta`), con reglas anti-invención de cifras, primera escena `title`, última `cta` y alternancia de tipos. `normalizeMotionScene` valida cada escena y cae a `title` si faltan datos; hay guión de respaldo sin LLM.
- [x] Flujo de producción: con `visualMode: motion`, `produce.ts` usa ese planificador, **omite la búsqueda de stock** y manda las escenas a Remotion. La duración de cada escena la fija la voz (+0.6 s, mínimo 3 s) en lugar de comprimir el audio para caber en un clip. El CTA toma URL y teléfono de la marca.
- [ ] Probar el flujo completo con el LLM, ElevenLabs y PocketBase reales (en este entorno no hay claves ni base de datos, así que solo se probó la normalización y el render de Remotion).
- [x] Primeros 5 tipos de escena gráficos en Remotion, sin media de video: `title` (texto palabra por palabra), `stat` (contador animado que se ajusta al ancho), `list` (ítems escalonados), `quote` y `cta` (botón con pulso). Fondo generado por código (`Backdrop`: degradado con luces del color de acento que derivan). Si la escena trae media, se usa como fondo en lugar del `Backdrop`.
- [x] Otros 4 tipos de escena gráficos: `compare` (dos columnas; apiladas en vertical), `chart` (barras que crecen y cuentan), `timeline` (línea que se dibuja; en fila en horizontal y en columna en vertical) y `kinetic` (frase clave con palabras de énfasis en color de acento). El planificador ya los puede pedir y `normalizeMotionScene` los valida (cae a `title` si faltan datos).
- [x] `split` y `gallery` (necesitan media) y las plantillas con identidad propia: hechos en los cambios #20–#22 (`peach` y `editorial`).
- [x] Imágenes del usuario: subida en la web y escenas `split`/`gallery` (cambio #21). Queda pendiente usarlas como fondo de una escena gráfica.
- [ ] Validar costo, tiempo y estabilidad contra la línea base.
- [x] Pruebas automáticas del planificador y las reglas que faltaban: primera escena `title`, última `cta`, nunca tres del mismo tipo seguidas (la tercera pasa a kinetic/highlight/quote con su narración), y reintento si el LLM devuelve menos del 70 % de las escenas pedidas. 12 pruebas en `planner.test.ts` (incluidas las del flujo completo con respuestas simuladas). Cambio #39.
- [x] Regenerar una sola escena desde la revisión (gate `script` de `motion`): botón «Regenerar esta escena» con indicación opcional, y herramienta MCP `regenerate_scene`. Guarda antes tus ediciones, el worker reescribe solo esa escena (otro tipo que las vecinas por defecto; primera `title`, última `cta`) y vuelve a pausar. Cambio #37. Lo mismo en videos con stock: cambio #49.
- [x] Fondos de imagen detrás de escenas gráficas (`title`, `cta`, `kinetic`, `quote`, `stat`) con velo oscuro y texto claro (también en looks claros). El planificador puede pedir `data.bg` (número de una imagen subida) cuando hay imágenes; se edita en el JSON de la revisión. Cambio #38. Las escenas de datos también aceptan fondo (cambio #44). Falta desenfoque opcional.
- [x] Imágenes propias en el modo `motion` (subida en la web, escenas `split` y `gallery`, planificador que las cita por número; cambio #21). Sin probar con una subida real.
- [x] Que el planificador "vea" las imágenes (descripción con un modelo de visión, como ya hace el flujo de inmuebles; cambio #23). Sin probar con un modelo real.
- [~] Imagen de referencia de estilo: hecho a mano con 2 imágenes (looks `peach` y `editorial`, #22) y automático por video (#24: se sube una captura y la visión extrae el tema). Guardado como look propio de la cuenta en el cambio #25 (colección `custom_looks`, migración 017).

### Fase 6 — Modos híbridos
- [ ] `motion + stock`: fuente por escena (`stock` | `none`).
- [ ] `motion + ia`: fuente por escena (`ai` | `none`), reutilizando `images.ts` / `produce-ai.ts`.
- [ ] `motion + stock + ia`: asignación por escena con tope de IA.
- [ ] Estimación de costo por modo visible para el usuario.
- [ ] Decidir proveedor y tope de gasto por video para los modos con IA antes de construirlos.

### Fase 7 — Catálogo grande y selector
- [ ] Ampliar a ~12 plantillas y ~12 tipos de escena.
- [ ] Previews pre-renderizados / Player en la UI.
- [~] Selector de plantilla y de modo en creación y revisión: hecho en la creación del video de stock (web: campo "Tipo de video"; MCP: `visualMode` y `list_visual_modes`; cambio #17). Falta mostrarlo en revisión, un selector de plantilla con vista previa y que los modos con IA aparezcan cuando existan.
- [x] Galería de looks y escenas: `/app/galeria` muestra 13 tipos de escena en los 7 looks (91 stills verticales pre-renderizados en `apps/web/public/gallery`, ~1 MB). Se regeneran con `npm run gallery:render -w @agc/worker` (≈1 min) cuando cambian looks o escenas; la página avisa de los looks sin vista previa. Cambio #36. Falta previsualizar horizontal y con movimiento (Player).
- [x] Looks propios en el MCP: `list_looks` (integrados + propios), `custom_look_id` en `create_stock_video` y `rename_custom_look` / `delete_custom_look`. Cambio #35.
- [x] Borrar y renombrar los looks propios: página `/app/looks` (con confirmación al borrar) y funciones `renameCustomLook` / `deleteCustomLook` con comprobación de cuenta. Si un look se borra con un video en cola, el worker sigue con el look base. Cambio #35.

### Fase 8 — Profundidad y consolidación
- [ ] Blend modes, grano, viñeta animada, cortes en beat (`@remotion/media-utils`).
- [ ] Decidir el rol final de ffmpeg (fallback o retiro) y limpiar código muerto.
- [ ] Documentar el pipeline y los pasos para crear una plantilla nueva.
- [x] Pruebas visuales de regresión: `npm run gallery:check -w @agc/worker` renderiza otra vez la imagen final de cada escena y look (91) y la compara con la galería guardada en la web, que hace de línea base. Cambio #53.
- [x] Pruebas unitarias: `normalizeMotionScene`, `fallbackMotionScript`, `sanitizeTheme` (#33), planificador (#39) y transiciones (#40). `npm test` en la raíz corre el worker (46) y Remotion (8).

### Fase 9 — Presentador (talking head) con motion graphics *(futura)*
Requisito previo: fase 5 estable (escenas gráficas y planificador funcionando con servicios reales). Ver el diseño en 4.7.
- [x] 9.0 Desglosar la referencia (<https://youtube.com/shorts/V0PzEBcnAdk>): hecho con la grabación de pantalla de Sergio (ver 4.7: tabla de modos con tiempos, ritmo, estilos de subtítulo, paleta y elementos recurrentes). Pendiente solo reunir 3–5 referencias más para no sobreajustar a un único estilo.
- [ ] 9.1 Modelo `OverlaySpec` y capa de overlays en Remotion sobre cualquier video base (zona fija, delante de la persona). Primer valor entregable.
- [~] 9.2 Transcripción con tiempos por palabra y subtítulos con palabra activa resaltada: los subtítulos con palabra activa ya existen (#34) para voz de ElevenLabs; falta transcribir la grabación de un presentador.
- [ ] 9.3 Seguimiento de cabeza y anclas "encima de la cabeza" / laterales, con zonas seguras.
- [ ] 9.4 Máscara de persona (**imprescindible** para el efecto de la referencia: la cabeza sobresale de la ventana). Segmentación de video en el servidor propio; validar método, calidad en pelo y costo de cómputo sobre muestras reales. Generar un video-máscara o alfa por grabación.
- [ ] 9.4b Modos de composición (`full`, `window`, `cutout`) con ventana de fondo real recortada por una forma y transiciones animadas entre modos.
- [ ] 9.5 Planificador LLM de overlays a partir de la transcripción y la pista de cabeza.
- [ ] 9.6 Entrada: el usuario **sube su grabación** (decidido); el avatar de IA existente queda como segunda fuente opcional. Revisión de overlays y de los cambios de modo en una línea de tiempo.
- [ ] 9.7 Plantillas de estilo para presentador (reutilizando el catálogo de la fase 7). Del desglose salen las piezas gráficas a construir: tarjeta de terminal/código con texto que se escribe, tarjeta "icono de app" con rótulo de capítulo, captura con frase resaltada, anillo/barra de progreso, cifra enorme con degradado, marco que se dibuja alrededor de un texto, diálogo con opciones, y los tres estilos de subtítulo por modo.

## 6. Orden recomendado

1. Fases 0–1: sin render estable no se apuesta nada más.
2. Fases 2–3 (animación): mejoran de inmediato lo que ya existe y se pueden hacer en paralelo con la 4.
3. Fase 4: base obligatoria para todo lo de plantillas.
4. Fase 5 antes que la 6: el modo `motion` es el más barato y valida el diseño de escenas antes de sumar stock e IA.
5. Fases 7–8 al final.
6. Fase 9 (presentador con motion graphics) cuando el proyecto lo amerite; el paso 9.1 se puede adelantar porque solo depende de las escenas gráficas ya hechas.

## 7. Riesgos

| Riesgo | Mitigación |
|---|---|
| Cuelgues de Chrome | Aislamiento, timeout, reintento, fallback a ffmpeg; el modo `motion` evita decodificar video |
| Refactor de `NewsVideo.tsx` rompe proyectos existentes | Migrar looks a plantillas con compatibilidad; probar con la línea base |
| El catálogo crece sin consistencia | Escenas compartidas; cada plantilla solo aporta tokens, movimiento y transiciones |
| Videos sin media se sienten vacíos | Fondos generados con movimiento, tipografía cinética, formas; validar con Sergio en el piloto |
| Costo de IA se dispara en modo híbrido | Tope de escenas IA y estimación visible antes de generar |
| Transiciones desfasan audio/subtítulos | Compensar duración de transición y validar contra TTS |
| El layout se sobrescribe al evolucionar plantillas | Tokens de layout aislados y respetados en cada cambio |
| Máscara de persona de mala calidad o muy costosa (fase 9) | La referencia depende de ella (cabeza fuera de la ventana), así que validarla primero con muestras reales en el servidor propio; mientras tanto, 9.1–9.3 (gráficos delante) ya dan valor |
| Datos faciales y privacidad (fase 9) | Todo se procesa en el servidor propio (sin servicios externos de visión); aun así no persistir pistas ni máscaras fuera del job e informar al usuario |

## 8. Archivos principales

- `packages/remotion/src/compositions/NewsVideo.tsx`, `PostCard.tsx`, `Root.tsx`, `config.ts`
- `packages/shared/src/looks.ts`, `social-layouts.ts`, `styles.ts`, `schemas.ts`, `jobs.ts`, `branding.ts`, `captions.ts`
- `apps/worker/src/pipeline/voice-render.ts`, `assemble-designed.ts`, `assemble.ts`, `render.ts`, `script.ts`, `stock.ts`, `images.ts`
- `apps/worker/src/pipeline/produce*.ts`, `apps/worker/src/index.ts`, `apps/worker/src/pipeline/common.ts`
- `apps/web/src/components/VideoLookEditor.tsx`, `CreateProjectHub.tsx`, `ScriptReviewForm.tsx`

## 9. Pendiente por definir

- Estilo de transiciones preferido y nivel de texto cinético.
- Tiempo de render máximo aceptable por video.
- Qué plantillas van primero en el catálogo.
- Si `visualMode` aplica a todos los tipos de proyecto o solo a videos de contenido (hoy solo `stock_video`).
- Cuándo probar el modo `motion` con OpenRouter, ElevenLabs y PocketBase reales.
- Presentador (fase 9): ¿el servidor propio tiene GPU (o cuánta CPU) para segmentar video? Define qué modelo de máscara es viable. ¿Qué formas de ventana se quieren (arco, círculo, rectángulo redondeado)? ¿Cuánto dura típicamente un video de este estilo?
- A qué repositorio se suben estos cambios (el único remoto hoy es `ideapunkt/AGC`).

## 10. Registro de cambios

Rama de trabajo: `feat/video-animation-templates` (local, sin commit ni push todavía).

| # | Fase | Cambio | Archivos |
|---|---|---|---|
| 1 | 3 | Animaciones con `spring()`: lower-third con stagger, headline/whisper, títulos de escena, subtítulos con pop, logo con rebote, bumpers escalonados. Ken Burns con ease in-out. No cambia posiciones ni duraciones. | `packages/remotion/src/motion.ts` (nuevo), `compositions/NewsVideo.tsx` |
| 2 | 2 | Transiciones `slide`, `wipe`, `zoom` y crossfade real vía cola visual de la escena anterior; el audio no se mueve. Tipo `VideoLookTransition` ampliado y looks `news`/`social` retocados. Verificado con stills renderizados (slide y wipe vistos en pantalla; zoom y crossfade renderizaron sin error pero no los inspeccioné visualmente). | `NewsVideo.tsx`, `packages/shared/src/looks.ts` |
| 3 | 4 | Refactor sin cambio de comportamiento: `NewsVideo.tsx` pasa de 981 a 158 líneas; lógica movida a `types.ts`, `look.ts`, `transitions.ts`, `util.ts` y `layers/*`. Verificado con 3 renders (frame de lower-third, slide y wipe) cuyo hash md5 es idéntico al de antes del refactor; `tsc --noUnusedLocals` limpio. | `packages/remotion/src/**` |
| 4 | 4 | Contrato de plantillas en `packages/shared`: `VisualMode` (`motion`, `motion_stock`, `motion_ai`, `motion_stock_ai`) con rango de costo, `MediaSource`, `SceneType` (12 tipos, solo `footage` implementado), `SceneSpec` (zod), `validateSceneForMode` y `TEMPLATE_CATALOG` (5 plantillas = los looks actuales, para no romper proyectos existentes). Sin cambios de comportamiento: nada lo consume todavía. Probado con un script de humo (modo `motion` rechaza stock; `footage` sin media falla; `stat` sin media pasa). | `packages/shared/src/templates.ts`, `index.ts` |
| 5 | 4 | `visualMode` como campo opcional de `stock_video`: esquema (`createStockVideoInput`, excluido de `createAiVideoInput`), `visualModeFromBody` en la web, payload del job, lectura en `produce.ts` y uso en `voice-render.ts` (`usesRemotionAssembly`), guardado en el manifest. `IMPLEMENTED_VISUAL_MODES` arrancó como `['motion_stock']` (el cambio #9 añadió `motion`); `motion_ai` y `motion_stock_ai` fallan en validación con "todavía no está disponible". Sin migración de base de datos (viaja en el JSON del payload). Comportamiento por defecto sin cambios. Probado con smoke test (sin campo → ok, `motion_stock` → ok, `motion` → rechazado, valor inválido → rechazado, AI ignora el campo, tabla de verdad de `usesRemotionAssembly`). | `packages/shared/src/{templates,schemas,jobs}.ts`, `apps/web/src/server/create.ts`, `apps/web/src/app/api/videos/create/route.ts`, `apps/worker/src/pipeline/{produce,voice-render}.ts` |
| 6 | 4 | Tokens de layout: todos los valores `vertical ? a : b` de posición, margen y tamaño de las capas pasaron a `layout.ts` (`LAYOUT_HORIZONTAL` / `LAYOUT_VERTICAL` + `layoutFor`). Verificado con 9 renders verticales (bumper de entrada, escena y bumper de salida × looks `news`, `social`, `cinematic`, que cubren lower-third, headline, whisper, letterbox y franja de contacto): cada uno es idéntico byte a byte al render del código anterior. | `packages/remotion/src/layout.ts` (nuevo), `layers/*` |
| 7 | 5 | Escenas gráficas dibujadas por código: `title`, `stat`, `list`, `quote`, `cta` (`scenes/ContentScenes.tsx`) sobre un `Backdrop` generado (`scenes/Backdrop.tsx`). `SceneProps` gana `type`, `data` y `label`; `SceneLayer` las dibuja encima del fondo, con subtítulos y audio como siempre. Tokens `layout.scene` añadidos. La cifra se ajusta al ancho (se corrigió un desborde en vertical detectado en el render). Verificado con renders de las 5 escenas en horizontal y 2 en vertical; los planos de video siguen idénticos píxel a píxel (md5). `templates.ts` marca esos 5 tipos como `implemented`. Se conectaron al guion y a la producción en el cambio #9. | `packages/remotion/src/scenes/*`, `layers/SceneLayer.tsx`, `types.ts`, `layout.ts`, `packages/shared/src/templates.ts` |
| 8 | 5 | Demo completa para validar el diseño: 35 s con bumper de entrada y salida, 2 planos de video con transición, y las 5 escenas gráficas. Se renderizó en horizontal (`slide`) y vertical (`wipe`, headline) con `remotion render`. **36 s de render para 35 s de video** (4 hilos, sin cuelgues). Archivos en `packages/remotion/out/` (ignorado por git). Sin narración ni música: falta oír el ritmo con audio real. | — |
| 9 | 5 | Modo `motion` de punta a punta en código: `IMPLEMENTED_VISUAL_MODES` ahora incluye `motion`; el esquema de escenas del borrador acepta `type`/`label`/`data`; `produce.ts` ramifica por `motionMode`; `voice-render.ts` fija la duración por la voz y pasa `type`/`data`/`label` a Remotion. **Sin red de seguridad ffmpeg en motion**: si Remotion falla se relanza el error (el montaje ffmpeg saldría negro sin metraje) y el watchdog ya no cambia motion a ffmpeg. `motion` + modo guiado se rechaza al crear (la pantalla de revisión actual descartaría `type`/`data`). Typecheck de todo el monorepo en verde; `normalizeMotionScene` probado con 8 casos (cifra sin valor, lista de un ítem, tipo no permitido, etc.). **No probado de punta a punta**: faltan claves de OpenRouter/ElevenLabs y PocketBase en este entorno. | `apps/worker/src/pipeline/{script-motion,produce,voice-render,render}.ts`, `packages/shared/src/{templates,schemas,jobs}.ts` |

| 10 | 5 | 4 tipos de escena nuevos (`compare`, `chart`, `timeline`, `kinetic`) en `scenes/DataScenes.tsx`; helpers comunes extraídos a `scenes/parts.tsx`; planificador y normalizador ampliados (prompt con los 9 tipos, reglas para no inventar cifras en `chart`); `templates.ts` los marca como implementados. **Corrección de layout**: el marco de las escenas gráficas ignoraba sus márgenes (el `AbsoluteFill` trae ancho y alto 100 %), por lo que el contenido se salía por la derecha y quedaba más abajo del centro previsto; ahora respeta `layout.scene` y queda centrado en su zona. Verificado con renders (horizontal y vertical) de las 4 escenas nuevas y de la cifra; los planos de video siguen idénticos (md5). `normalizeMotionScene` probado con 7 casos más. | `packages/remotion/src/scenes/*`, `types.ts`, `apps/worker/src/pipeline/script-motion.ts`, `packages/shared/src/templates.ts` |
| 11 | 9 | Solo documentación, sin cambios de código: se añade el caso "presentador con motion graphics sobre la cabeza" como sección 4.7 y fase 9 (futura), con riesgos y preguntas abiertas. No se pudo ver el video de referencia. | `agc.md` |
| 12 | 9 | Solo documentación: se registran las 3 respuestas de Sergio (el usuario sube la grabación; gráficos detrás de la persona y fondo real visible a ratos; todo en servidor propio) y se analiza el fotograma de referencia. Cambia el diseño de 4.7: la máscara de persona pasa de opcional a imprescindible, aparecen la "ventana de fondo real" y los modos de composición `full`/`window`/`cutout`, y la fase 9 gana el paso 9.4b. | `agc.md` |
| 13 | 9 | Solo documentación: se analiza la grabación de pantalla completa de la referencia (35,5 s, 9 hojas de contacto cada 0,5 s). Se añade a 4.7 la tabla de modos con tiempos, el ritmo (cambio cada 1,5–5 s), los tres estilos de subtítulo, la paleta y los elementos gráficos recurrentes. Hallazgo clave: la máscara de persona solo se usa en `window` y casi nunca hay gráficos que la persona tape; el gráfico puro corta la imagen de la persona y deja solo su voz. 9.0 pasa a hecho y 9.7 lista las piezas gráficas a construir. | `agc.md` |
| 14 | 1 | Reintento de Remotion: `withRemotionRetry` en `voice-render.ts` hace 2 intentos antes de caer a ffmpeg (o fallar, en modo `motion`), avisa en el log del job y registra duración e intento en el log del worker. Ya existía el corte por falta de frames (90 s) en `render.ts`; no se tocó. No probado con un render real que falle: solo typecheck de todos los workspaces. | `apps/worker/src/pipeline/voice-render.ts` |
| 15 | 4 | Identidad propia por look en las escenas gráficas: nuevo campo `surface` en `looks.ts` (news/social/cinematic oscuros; corporate con rejilla sobre fondo claro; minimal claro liso), que viaja a Remotion; `sceneTheme` y `Backdrop` lo usan (glow/grid/flat). En fondo claro sin metraje se quita el scrim y la viñeta oscuros y el subtítulo pasa a tinta oscura. Verificado con stills de corporate y cinematic; news sigue con el mismo fondo. | `packages/shared/src/looks.ts`, `packages/remotion/src/{types,look}.ts`, `scenes/{Backdrop,parts,DataScenes,ContentScenes}.tsx`, `layers/{SceneLayer,Captions}.tsx` |
| 16 | 4 | Demo con las 9 escenas gráficas en `news` (oscuro) y `corporate` (claro con rejilla), 1068 fotogramas cada una. Revisándola salieron dos fallos en fondo claro y se corrigieron: el título persistente del video salía en blanco (ahora tinta oscura cuando todo el video es gráfico sobre fondo claro) y el texto del botón del CTA salía oscuro sobre azul (ahora blanco). Demos en `packages/remotion/out/demo-news.mp4` y `demo-corp.mp4`. | `layers/TitleCard.tsx`, `compositions/NewsVideo.tsx`, `scenes/ContentScenes.tsx` |
| 17 | 7 | Selector del tipo de video. Web (`CreateProjectHub.tsx`): campo "Tipo de video" (Remotion + stock / 100 % Remotion) en el formulario de stock; con 100 % Remotion el modo queda solo en Auto (el guiado aún no existe) y el texto y el botón cambian. MCP: `create_stock_video` y `create_news_video` aceptan `visualMode` (`motion_stock` | `motion`) y hay una herramienta nueva `list_visual_modes`; el video de IA no lo recibe. `@agc/shared/client` exporta el catálogo de modos. Solo typecheck de todos los workspaces: no se probó la pantalla ni se creó un job real. | `apps/web/src/components/CreateProjectHub.tsx`, `apps/mcp/src/index.ts`, `packages/shared/src/client.ts` |
| 18 | 5 | Cuatro tipos de escena nuevos tomados del desglose de la referencia, en `scenes/RichScenes.tsx`: `terminal` (ventana con líneas que se escriben y borde que brilla), `badge` (tarjeta con icono de app, 9 iconos SVG propios, rótulo de capítulo y título en serif cursiva con degradado), `progress` (anillo o barra que se llena, con marco que se dibuja) y `highlight` (tarjeta de texto con marcador que subraya frases). Ya están en el catálogo compartido (13 tipos implementados), en el normalizador y en el prompt del planificador (con regla: `progress` solo con porcentaje real). Renderizados en vertical en `news` y `corporate`; ajustados los contrastes del terminal y del marcador en fondo claro. No probado con el planificador real (sin OpenRouter aquí). | `packages/remotion/src/scenes/RichScenes.tsx`, `ContentScenes.tsx`, `types.ts`, `packages/shared/src/templates.ts`, `apps/worker/src/pipeline/script-motion.ts` |
| 19 | 3 | Pulido de las escenas actuales: la última palabra del título va en color de acento; la cifra grande lleva degradado; la lista pasa a filas con tarjeta y círculo numerado; el fondo gana anillos finos que derivan lentamente (en `glow` y `grid`); la etiqueta de marca del título es legible sobre fondo claro. Verificado con stills de título, cifra y lista en vertical en `news` y `corporate`. | `scenes/{parts,ContentScenes,Backdrop}.tsx`, `layers/TitleCard.tsx` |
| 20 | 5 | Escenas con imagen propia en Remotion (`scenes/MediaScenes.tsx`): `split` (imagen con recorte que se revela + texto, a izquierda o derecha, o arriba en vertical) y `gallery` (2–4 imágenes en cuadrícula con giro leve). Leen `data.image` / `data.images` (archivos de la carpeta pública o URL) y llevan zoom lento. Marcadas como implementadas en el catálogo, pero el planificador **todavía no las elige**: requieren media (`media: required`) y aún no hay subida de imágenes por escena. Verificadas con stills en vertical y horizontal. | `scenes/MediaScenes.tsx`, `ContentScenes.tsx`, `types.ts`, `packages/shared/src/templates.ts` |
| 21 | 5 | Imágenes propias de punta a punta en el modo 100 % Remotion. Web: el formulario de stock pasa a multipart y, con "100 % Remotion", muestra "Imágenes propias (opcional)" (hasta 8; JPG, PNG o WebP). La ruta crea los `uploads` y `enqueueStockVideo` valida que sean de la cuenta, los liga al video y manda `upload_ids` en el payload. Worker: `produce.ts` descarga las imágenes a la carpeta pública (`user-img-N.ext`) y el planificador recibe cuántas hay: solo entonces puede elegir `split` y `gallery`, citándolas por número; `normalizeMotionScene` convierte número→archivo y cae a `title` si el número no existe o la galería tiene menos de 2. Probado el normalizador con 5 casos y typecheck; **no** probado con una subida real ni con el planificador. El planificador no ve las imágenes: no puede saber qué muestran. | `packages/shared/src/{schemas,jobs}.ts`, `apps/web/src/app/api/videos/create/route.ts`, `apps/web/src/components/CreateProjectHub.tsx`, `apps/worker/src/pipeline/{produce,script-motion}.ts` |
| 22 | 4 | Temas a partir de imágenes de referencia, hechos a mano con las dos que compartió Sergio. El `surface` de cada look gana `accent2` (segundo color), `display` (tipografía condensada, Bebas Neue vía `@remotion/google-fonts`, con respaldo Oswald/Impact), `radius`, `card` (`tint`/`solid`/`outline`) y `motif` (`rings`/`circles`/`none`). Dos looks nuevos: **Durazno y acero** (`peach`: arena, bloques durazno y azul acero, mayúsculas condensadas, tarjetas sólidas) y **Editorial rojo** (`editorial`: marfil, acento rojo, línea verde azulada, tarjetas de contorno redondas y círculos que se dibujan sobre una línea). Lista y comparativa usan el estilo de tarjeta del look; la cifra con degradado solo en fondos oscuros. Verificado con stills de título, cifra, lista y comparativa (vertical) y de la cifra (horizontal). `VIDEO_LOOK_KEYS` pasa a 7 (también en MCP). La fuente condensada se descarga de Google Fonts en el render: si el servidor no tiene internet, cae a la de respaldo. | `packages/shared/src/looks.ts`, `packages/remotion/src/scenes/{parts,Backdrop,ContentScenes,DataScenes,RichScenes}.tsx`, `types.ts`, `apps/mcp/src/index.ts` |
| 23 | 5 | El planificador del modo `motion` ahora "ve" las imágenes propias: `image-notes.ts` manda miniaturas (1000 px, desde PocketBase) al modelo de visión ya configurado (`visionJson`, mismo que usa inmuebles) y obtiene para cada una un `label` y unas `notes`; el prompt del guión las lista numeradas con esa descripción y pide usar cada imagen solo en la escena cuya narración trate de lo que muestra. Si la visión falla, el video sigue con las imágenes "sin descripción" (no rompe el job). Solo typecheck: no probado con un modelo real. | `apps/worker/src/pipeline/{image-notes,produce,script-motion}.ts` |
| 24 | 4 | Tema desde una imagen de referencia (versión mínima, solo para ese video). Web: en el modo 100 % Remotion hay un campo "Imagen de referencia de estilo"; `readCreateBody` ahora también agrupa los archivos por campo (`fileFields`) para separarla de las imágenes de contenido. El esquema y `enqueueStockVideo` aceptan `style_upload_id` (validado contra la cuenta). Worker: `theme-from-image.ts` manda la imagen al modelo de visión y pide paleta, tipografía, forma de tarjeta, esquinas y motivo; `sanitizeTheme` valida los colores (hex), garantiza legibilidad del texto sobre el fondo, acota esquinas y valores de catálogo, y descarta lo inservible. El resultado pisa el acento y el `surface` del look elegido solo en ese video (`themeOverride` en `voice-render.ts`). Modelo de visión por defecto para estas funciones: `google/gemini-3.8-flash` (existe en OpenRouter, acepta imágenes), cambiable con `OPENROUTER_VISION_MODEL`. Probado el validador con 7 casos (se corrigió un umbral que descartaba el durazno sobre arena) y typecheck/build; **no** probado con una llamada real al modelo. Guardar el tema como look propio de la cuenta sigue pendiente. | `apps/worker/src/pipeline/{theme-from-image,image-notes,produce,voice-render}.ts`, `packages/shared/src/{schemas,jobs}.ts`, `apps/web/src/{server/create.ts,app/api/videos/create/route.ts,components/CreateProjectHub.tsx}` |
| 25 | 4 | Looks propios por cuenta. Migración `017_custom_looks.js` (colección `custom_looks`: cuenta, usuario, nombre, tema JSON) y `custom-looks.ts` en `shared` (esquema zod del tema, listar/leer/crear con control de cuenta; el tipo `ThemeOverride` pasa a vivir ahí y lo valida al leer). Web: en el modo 100 % Remotion, "Guardar ese estilo como…" junto a la referencia y un selector "Estilo guardado" (solo si la cuenta tiene looks). Worker: con `custom_look_id` aplica el tema guardado sin llamar a la visión; con referencia + nombre extrae el tema y lo guarda (si guardar falla, el video sigue). La referencia tiene prioridad sobre el estilo guardado. La página tolera que la colección no exista todavía. **Hay que desplegar la migración antes de usarlo.** Verificado: typecheck, build de la web, sintaxis de la migración y que el tema validado pasa el esquema; no probado contra un PocketBase real. | `pocketbase/migrations/017_custom_looks.js`, `packages/shared/src/{custom-looks,schemas,jobs,index}.ts`, `apps/worker/src/pipeline/{produce,theme-from-image}.ts`, `apps/web/src/{app/app/page.tsx,components/CreateProjectHub.tsx,app/api/videos/create/route.ts}` |
| 26 | 5 | Las imágenes que van al modelo de visión (descripción de imágenes propias y referencia de estilo) se reducen a JPEG de máx 1024 px con ffmpeg (`toVisionDataUrl` en `image-notes.ts`; si falla, se manda el original). Motivo: en la base real las miniaturas de PocketBase ya no existen (migración 012 las quitó), así que el parámetro `1000x1000` devolvía el original, de hasta 20 MB. Probado con una captura (837 KB → 73 KB) y con un archivo inválido (cae al original). | `apps/worker/src/pipeline/{image-notes,produce}.ts` |
| 27 | 0 | Revisión del roadmap: se corrigieron puntos desactualizados de la Fase 5 y se añadieron los que faltaban en cada fase (medición, comprobaciones al arrancar, limpieza, cola de render, modo guiado para `motion`, transiciones por tipo de escena, palabra activa en subtítulos, tipografía por look, pruebas del planificador, galería de looks, `list_looks` en MCP, pruebas visuales de regresión). Nuevo `npm run bench:render` (`apps/worker/src/bench/render.ts`) con props de ejemplo en `apps/worker/bench/`. Primera medición, en mi Mac y con los ajustes conservadores del worker: 44,5 s de video vertical (1068 fotogramas) en 60,7 s, 17,6 fps, 294 MB de memoria del proceso. **No es la cifra de tu servidor**: hay que correrlo allí. | `agc.md`, `apps/worker/src/bench/render.ts`, `apps/worker/bench/*.json`, `apps/worker/package.json`, `.gitignore` |
| 28 | 1 | Cola de render: `withRenderSlot` hace que solo haya un render de Remotion a la vez por worker. Motivo: `WORKER_CONCURRENCY` vale 2 por defecto y `bundleRemotion` reemplaza una carpeta compartida (`agc-remotion-public`), así que dos renders simultáneos se pisaban, además de duplicar el uso de memoria con Chrome. Envuelve `renderAgcVideo` y el bloque de bundle + placas de `produce-social.ts`; el watchdog de 90 s solo cuenta desde que el render tiene turno; mientras espera se emite un avance `queued` cada 15 s. Probado con 3 trabajos simultáneos (orden y sin solape, y el turno se libera si uno falla). Además `preflight.ts` comprueba ffmpeg, Chrome fijado y disco al arrancar el worker y sale con un mensaje claro si falta algo esencial. | `apps/worker/src/pipeline/{render,produce-social}.ts`, `apps/worker/src/{preflight,index}.ts` |
| 29 | 1 | Métricas por render persistentes: nueva colección `render_metrics` (migración 018, aplicar con `npm run db:migrate`). `voice-render.ts` registra cada montaje (motor remotion/ffmpeg, intentos, si hubo fallback, segundos de render, duración del video, escenas, MB, modo, look, error). `renderStats(pb, días)` resume tasa de fallback, tiempo medio y segundos de render por segundo de video. | `pocketbase/migrations/018_render_metrics.js`, `packages/shared/src/render-metrics.ts`, `apps/worker/src/pipeline/voice-render.ts` |
| 30 | 1 | Comando `render:stats` en el worker: imprime montajes correctos/fallidos, tasa de fallback a ffmpeg, reintentos, tiempo medio y segundos de render por segundo de video, agrupado por motor · modo · orientación. Carga `.env.local` como `dev`. Probado contra PocketBase real (0 montajes por ahora). | `apps/worker/src/render-stats.ts`, `apps/worker/package.json` |
| 31 | 1 | Limpieza de carpetas de trabajo: `startWorkDirCleanup` (arranque + cada hora) borra `/tmp/agc-work/<video>` sin tocar en más de 6 h, que son de jobs que murieron. Probado con una carpeta de 10 h (borrada) y una reciente (conservada). | `apps/worker/src/{cleanup,index}.ts` |
| 32 | 1 | Modo guiado para `motion`: se quitó el rechazo en `enqueueStockVideo` y el selector `autoOnly` de la web. `ScriptReviewForm` muestra, para escenas con `type`, selector de tipo, rótulo y textarea JSON de `data`; `sceneDraftFromForm` los lee (JSON inválido da error claro). El worker pasa las escenas por `normalizeMotionScene` antes de voz y render. Probado: parseo del form, normalización y error de JSON; typecheck y `next build`. Sin probar con servicios reales. | `packages/shared/src/jobs.ts`, `apps/web/src/{components/{CreateProjectHub,ScriptReviewForm}.tsx,server/review-forms.ts}`, `apps/worker/src/pipeline/produce.ts`, `apps/mcp/src/index.ts` |
| 33 | 8 | Primeras pruebas automáticas con `node:test` + tsx (sin dependencias nuevas): 17 casos sobre `normalizeMotionScene` (caídas a `title`, recortes, split/gallery con imágenes), `fallbackMotionScript` y `sanitizeTheme` (contraste, valores de catálogo, radio, accent2). Comando `npm test -w @agc/worker`. | `apps/worker/src/pipeline/{script-motion,theme-from-image}.test.ts`, `apps/worker/package.json` |
| 34 | 3 | Subtítulos con palabra activa: `groupCaptions` conserva el tiempo de cada palabra de ElevenLabs (`words`), `fitSpeechToClip` los reescala con `scaleSpan` al acelerar el audio, `voice-render.ts` los pasa a Remotion en frames y `CaptionCueView` pinta la activa con el acento del look (con un salto de escala de 5 frames), las dichas en blanco y las pendientes al 62 %. Nueva opción `highlight` en `captionLook` (por defecto encendida; casilla en el editor de subtítulos; los videos sin tiempos muestran la frase entera). Verificado con stills (encendido y apagado), typecheck y 3 pruebas nuevas (20 en total). | `packages/remotion/src/layers/{Captions,SceneLayer}.tsx`, `packages/remotion/src/types.ts`, `packages/shared/src/captions.ts`, `apps/worker/src/pipeline/{tts,assemble,voice-render,captions.test}.ts`, `apps/web/src/components/CaptionLookEditor.tsx`, `apps/web/src/app/api/videos/[id]/captions/route.ts` |
| 35 | 7 | Gestión de looks propios: `renameCustomLook` y `deleteCustomLook` en shared (solo de la propia cuenta); página `/app/looks` con muestras de color, renombrar y borrar con confirmación, más rutas `/api/looks/[id]/{rename,delete}`; enlace desde el selector de estilo guardado. MCP: `list_looks`, `rename_custom_look`, `delete_custom_look` y `custom_look_id`. El worker tolera un look borrado con el video en cola. Probado: 4 pruebas nuevas con PocketBase falso (24 en total), typecheck y `next build`. Sin probar contra la base real. | `packages/shared/src/custom-looks.ts`, `apps/web/src/app/{app/looks/page.tsx,api/looks}`, `apps/web/src/components/CreateProjectHub.tsx`, `apps/mcp/src/index.ts`, `apps/worker/src/{pipeline/produce.ts,custom-looks.test.ts}` |
| 36 | 7 | Galería de looks y escenas: `apps/worker/src/gallery/render.ts` hace un solo bundle y un `renderStill` por escena y look (media 72 de 96 frames, JPEG a mitad de tamaño) con datos de ejemplo de los 13 tipos gráficos; guarda manifest. Página `/app/galeria` (carrusel por look) enlazada desde `/app/looks` y desde el formulario 100 % Remotion. `compositorLimits` y `chromeExecutable` pasan a exportarse de `render.ts`. Verificado con una hoja de contacto (peach, editorial, news, minimal, social, cinematic), typecheck y `next build`; la página no se abrió con sesión. | `apps/worker/src/gallery/render.ts`, `apps/worker/src/pipeline/render.ts`, `apps/web/src/app/app/{galeria,looks}/page.tsx`, `apps/web/public/gallery/**`, `apps/web/src/components/CreateProjectHub.tsx` |
| 37 | 5 | Regenerar una sola escena: `rewriteMotionScene` (worker) pide al LLM una escena nueva con el guion completo como contexto, la indicación del usuario y las reglas de rol/tipo; se descarta si cae a `title` sin ser lo pedido. `regenerateMotionScene` (shared) marca `resume_from: 'scene'` + `regen_scene`/`regen_hint` en el job; `produce.ts` reescribe, anota el gasto en el ledger y vuelve a pausar en el guión. Web: ruta `/api/videos/[id]/scene` (guarda el borrador primero), botón por escena y botón oculto por defecto para que Enter no regenere. MCP `regenerate_scene`. El catálogo de tipos del prompt pasó a una constante compartida. Probado: 5 pruebas con fetch simulado (29 en total), typecheck y `next build`. Sin probar con OpenRouter ni PocketBase reales. | `apps/worker/src/pipeline/{script-motion,produce,rewrite-scene.test}.ts`, `packages/shared/src/review.ts`, `apps/web/src/app/api/videos/[id]/scene/route.ts`, `apps/web/src/components/ScriptReviewForm.tsx`, `apps/mcp/src/index.ts` |
| 38 | 5 | Fondos de foto detrás de escenas gráficas: `SceneLayer` pinta un velo oscuro (50-74 %) y fuerza texto claro cuando una escena gráfica lleva `imageSrc`, aunque el look sea claro. `normalizeMotionScene` acepta `data.bg` en title/cta/kinetic/quote/stat (número o nombre de archivo, así sobrevive a la re-normalización tras la revisión; se conserva si la escena cae a title), el prompt del planificador lo explica (máx. 2 fondos) y `produce.ts` lo convierte en `imageSrc`. Verificado con stills en `news` (oscuro) y `peach` (claro), 4 pruebas nuevas (33 en total) y typecheck. Sin probar con imágenes ni LLM reales. | `packages/remotion/src/layers/SceneLayer.tsx`, `apps/worker/src/pipeline/{script-motion,produce,script-motion.test}.ts` |
| 39 | 5 | El planificador del modo `motion` impone en código lo que el prompt solo pedía: `shapeMotionScenes` (recorte al máximo, descarta escenas sin narración, primera `title`, última `cta`, rompe rachas de tres tipos iguales) y `writeMotionScript` reintenta una vez si hay menos del 70 % de escenas, quedándose con la mejor respuesta; si no hay al menos 2 escenas cae al guion local. 12 pruebas nuevas (45 en total); comprobado que las de variedad fallan si se desactiva la regla. Sin probar con el LLM real. | `apps/worker/src/pipeline/{script-motion,planner.test}.ts` |
| 40 | 2 | Transiciones nuevas `flip`, `clock` e `iris` en `transitions.ts` (se solapan con la escena anterior, así que no cambia el audio) y `pairTransition`, que elige la transición de entrada de cada escena: un look con `transitionPool` las alterna en orden; si su base no se solapa (cut, dip) o no hay pool, manda la base. `SceneLayer` recibe la transición por prop y `NewsVideo` la resuelve por pareja. Pools solo en `peach` y `editorial` (los demás looks y los videos de stock no cambian). El editor de looks mostraba «undefined» para slide/wipe/zoom: corregido y muestra el pool. Verificado con stills a mitad de transición entre dos fotos de colores distintos y 8 pruebas nuevas (54 en total, `npm test` en la raíz). Sin probar en un render completo. | `packages/remotion/src/{transitions,types}.ts`, `packages/remotion/src/{layers/SceneLayer,compositions/NewsVideo}.tsx`, `packages/shared/src/looks.ts`, `apps/web/src/components/VideoLookEditor.tsx`, `packages/remotion/src/transitions.test.ts`, `apps/worker/src/look-transitions.test.ts`, `package.json` |
| 41 | 4 | Tipografía por look: nuevo `fonts.ts` en Remotion con siete familias (`sans`, `condensed`, `serif`, `geometric`, `elegant`, `mono`, `grotesk`) que se descargan de Google Fonts solo si el look las pide, con pila de respaldo si falla la red; mayúsculas solo en las que lo piden (antes cualquier fuente distinta de la base las ponía). Asignadas a news (serif), social (geométrica), cinematic (serif fina), corporate (grotesk) y minimal (mono). El título de apertura y el rótulo de escena sobre metraje usan la fuente del look; las cifras se fuerzan alineadas porque Playfair/Cormorant las dibujan de estilo antiguo. La extracción de tema desde imagen y los looks propios aceptan las familias nuevas (el modelo de visión puede elegir serif, mono…). Galería regenerada y revisada. 5 pruebas nuevas (59 en total). Cambia el aspecto de los videos de stock de esos cinco looks (título y rótulos). Sin probar un render completo con descarga real de fuentes en el servidor. | `packages/remotion/src/{fonts,fonts.test}.ts`, `packages/remotion/src/scenes/*.tsx`, `packages/remotion/src/layers/{TitleCard,SceneLayer}.tsx`, `packages/remotion/src/compositions/NewsVideo.tsx`, `packages/shared/src/{looks,custom-looks}.ts`, `apps/worker/src/pipeline/theme-from-image.ts`, `apps/web/public/gallery/**` |
| 42 | 4 | Subtítulos con la tipografía del look: `captionLook.font` admite `look` (por defecto; los videos guardados con sans/serif/mono la conservan). `CaptionCueView` recibe `surface.display` del look y usa `captionTypography` (familia, mayúsculas, peso y escala por fuente: condensada 1.22, mono 0.88, etc.). Casilla nueva en el editor de subtítulos con aviso del límite de ffmpeg y rejilla de 4 opciones. La escala de `elegant` bajó de 1.14 a 1.0 tras ver que sus mayúsculas anchas pasaban a 3 líneas y pisaban el título en `cinematic`. Verificado con stills en news, cinematic, peach y minimal; 4 pruebas nuevas (63 en total). El comportamiento por defecto cambia para los videos nuevos. | `packages/remotion/src/{fonts,layers/Captions,layers/SceneLayer,types}.ts(x)`, `packages/shared/src/captions.ts`, `apps/web/src/components/CaptionLookEditor.tsx`, `packages/remotion/src/fonts.test.ts`, `apps/worker/src/captions.look.test.ts` |
| 43 | 4 | Formas propias para los cinco looks clásicos: radio y estilo de tarjeta por look (news 6 px contorno, social 30 px tinte, cinematic 2 px contorno, corporate 14 px tinte, minimal 10 px tinte) y cuatro motivos de fondo nuevos en `Backdrop` dibujados en SVG a píxeles reales: `rule` (doble filete de periódico, news), `diagonal` (bandas inclinadas, social), `frame` (esquinas de visor dentro del letterbox, cinematic) y `dots` (retícula de puntos, corporate); minimal queda sin motivo. Verificado con stills de la galería (91 regenerados) y typecheck; prueba nueva de firmas distintas (64 en total). | `packages/remotion/src/scenes/Backdrop.tsx`, `packages/remotion/src/types.ts`, `packages/shared/src/looks.ts`, `apps/worker/src/look-transitions.test.ts`, `apps/web/public/gallery/**` |
| 44 | 4 | Fondos de foto en escenas de datos: `BACKGROUND_SCENE_TYPES` suma list, compare, chart, timeline, progress, highlight y badge (antes solo title, cta, kinetic, quote, stat); el prompt del planificador lo indica. `SceneLayer` usa un velo más denso (0,70–0,88 frente a 0,50–0,74) en estas escenas para que barras y tarjetas se lean sobre la foto. Verificado con un still de `chart` sobre foto en `news`; prueba nueva (53 en el worker). | `apps/worker/src/pipeline/script-motion.ts`, `packages/remotion/src/layers/SceneLayer.tsx`, `apps/worker/src/pipeline/script-motion.test.ts` |
| 45 | 4 | Transiciones según el tipo de escena: `pairTransition` recibe el tipo de la escena anterior y de la nueva; si una es plano (`footage`) y la otra gráfica, entra con `dissolve` aunque el look pida giro, iris o reloj (útil para los modos híbridos de la fase 6). Entre escenas del mismo tipo manda el look; `cut`/`dip` no cambian. Prueba nueva (13 en remotion). Sin render completo de video con mezcla real. | `packages/remotion/src/transitions.ts`, `packages/remotion/src/compositions/NewsVideo.tsx`, `packages/remotion/src/transitions.test.ts` |
| 46 | 4 | Vistas previas animadas en la galería: `gallery:render` genera 4 fotogramas intermedios por escena (`<tipo>-1…4.jpg`, cuadros 8, 20, 34 y 52) además de la imagen final y lo anota en `manifest.previewFrames`; el componente cliente `GalleryPreview` los recorre cada 280 ms al pasar el ratón o enfocar, precargándolos. Sin `previewFrames` en el manifest se comporta como antes. Galería regenerada: 455 imágenes, 4,1 MB. La vista horizontal llegó en el cambio #47. | `apps/worker/src/gallery/render.ts`, `apps/web/src/components/GalleryPreview.tsx`, `apps/web/src/app/app/galeria/page.tsx`, `apps/web/public/gallery/**` |
| 47 | 4 | Vista horizontal de la galería: `gallery:render` renderiza también `AgcHorizontal` (solo imagen final, en `<look>/h/<tipo>.jpg`; `manifest.horizontal`), y la página tiene selector Vertical 9:16 / Horizontal 16:9 (`?formato=horizontal`); `GalleryPreview` admite proporción 16:9. Revisados stills de news y cinematic: el filete y las esquinas de visor encajan en 16:9. Galería: 546 imágenes, 5,2 MB. `next build` pasa; sin abrir la página con login. | `apps/worker/src/gallery/render.ts`, `apps/web/src/app/app/galeria/page.tsx`, `apps/web/src/components/GalleryPreview.tsx`, `apps/web/public/gallery/**` |
| 48 | 4 | Editor por tipo de escena en la revisión del guion: `SCENE_FIELDS` (shared) define los campos de los 13 tipos gráficos y `applyFieldText`/`fieldText` convierten entre texto y datos (listas una por línea, gráfica «Centro: 8», etapas «Visita \| texto», campos anidados de compare). El componente cliente `SceneDataEditor` sustituye al JSON: al cambiar el tipo parte de datos limpios y conserva solo `bg`; split y gallery siguen con JSON. Exportado por `@agc/shared/client` (el barril entero arrastra `node:crypto`). 6 pruebas nuevas (59 en el worker). `next build` y typecheck pasan; no probado en el navegador con login. | `packages/shared/src/{scene-fields,client,index}.ts`, `apps/web/src/components/{SceneDataEditor,ScriptReviewForm}.tsx`, `apps/worker/src/scene-fields.test.ts` |
| 49 | 4 | Regenerar una escena en videos de stock (gate `script`): `rewriteStockScene` en `script.ts` reescribe narración, título en pantalla y `visualQuery` (EN, distinta de las otras) con indicación opcional; `normalizeStockRewrite` descarta respuestas sin narración y conserva la búsqueda/título anteriores si vienen vacíos. El worker reanuda con `resume_from: 'scene'` también sin `motionMode` y vuelve a pausar en el guión. `regenerateMotionScene` acepta escenas sin tipo si el video es `stock_video` y no es de presentador (IA y presentador siguen excluidos). Botón y campo de indicación en el formulario; la herramienta MCP `regenerate_scene` ya sirve para ambos. 2 pruebas nuevas (61 en el worker). Typecheck y `next build` pasan; no probado con OpenRouter ni PocketBase reales. | `apps/worker/src/pipeline/{script,produce}.ts`, `packages/shared/src/review.ts`, `apps/web/src/components/ScriptReviewForm.tsx`, `apps/mcp/src/index.ts`, `apps/worker/src/rewrite-stock.test.ts` |
| 50 | 3 | Ken Burns variado: `cameraMove(index, offset)` y `cameraPose` en `motion.ts` (deterministas) sustituyen el zoom centrado y fijo. Punto focal (`transform-origin`) entre 6 posiciones, multiplicador de velocidad, deriva lateral/vertical proporcional al zoom y alternancia entrar/salir; `MotionFill` (video) y `KenBurns` (foto, 1,04→1,16) lo usan, y el segundo clip de una escena parte de otra pose. 3 pruebas nuevas (16 en remotion); still de 3 escenas de foto sin bordes. Sin render completo con video real. | `packages/remotion/src/motion.ts`, `packages/remotion/src/layers/Footage.tsx`, `packages/remotion/src/camera.test.ts` |
| 51 | 3 | Presets de movimiento por look: `MotionPreset` en `motion.ts` reescribe los tres resortes (editorial, snappy, bouncy) y su duración; `setMotionPreset(look.motion)` se fija al montar `NewsVideo`, así los ~40 usos de `revealStyle`/`springIn` lo heredan sin tocarlos (valor de módulo, válido porque cada página de render monta una sola composición). `motion` viaja en `remotionLookProps` solo si el look lo define. 3 pruebas nuevas (62 en el worker, 18 en remotion); still de social con preset `lively` renderiza bien. El efecto es de movimiento, no se aprecia en stills; falta verlo en un video. | `packages/remotion/src/{motion,types}.ts`, `packages/remotion/src/compositions/NewsVideo.tsx`, `packages/shared/src/looks.ts`, `packages/remotion/src/motion-preset.test.ts`, `apps/worker/src/look-transitions.test.ts` |
| 52 | 3 | Texto cinético en los títulos de video: `KineticTitle` en `TitleCard.tsx` parte el título en palabras y cada una entra con su resorte, escalonadas por `titleStagger` (de 1 a 4 fotogramas según el número de palabras, de modo que el título entero entra en unos 16). Los tres estilos (`headline` con rebote y escala, `whisper` y `lower-third` con deslizamiento) conservan posición, salida y composición; las palabras son `inline-block` con `white-space: pre` para que el salto de línea siga igual. Prueba nueva (19 en remotion). Revisado con stills de `social` en los fotogramas 14 y 60. | `packages/remotion/src/layers/TitleCard.tsx`, `packages/remotion/src/title-stagger.test.ts` |
| 53 | 5 | Pruebas visuales de regresión: `gallery:check` renderiza las imágenes finales (`render.ts --final`, vertical) en una carpeta temporal, las decodifica con ffmpeg a RGB y las compara con `apps/web/public/gallery` (`compare.ts`: diferencia media y fracción de píxeles que cambian más de 32/255). Dos renders iguales dieron 0,000 % de diferencia, así que los umbrales son estrictos (0,05 %): un cambio del radio de tarjeta de social (30→4) dio 0,17 % y lo habría detectado (comprobado a mano; se revirtió). Si el cambio es intencionado se regenera la galería y se sube con él. Tarda ~70 s. 4 pruebas unitarias de la comparación (66 en el worker). Se corre a mano, no está en `npm test`; sin ffmpeg no funciona. | `apps/worker/src/gallery/{check,compare,render}.ts`, `apps/worker/src/gallery/compare.test.ts`, `apps/worker/package.json` |

**Notas para revisar a mano**
- El look `news` pasa de cortes secos a wipe rápido y `social` de dissolve a slide; si prefieres conservar los anteriores, es un cambio de dos líneas en `looks.ts`.
- Las demos nuevas (cambio #16) ya llevan el layout corregido. En ellas el contenido queda en la mitad superior; si quieres más centrado, es `layout.scene` (`top`/`bottom`).
- **Para ajustar el layout a mano, edita `packages/remotion/src/layout.ts`.** No hace falta tocar las animaciones.
- En el preview, la etiqueta de escena ("APERTURA") se encima con el tag de marca del lower-third (`top: 48` en ambos). Ya pasaba antes; es ajuste de layout.
- `package.json` de `@agc/remotion` declara `remotion ^4.0.297`; se usó `trimBefore` en `OffthreadVideo` (instalado 4.0.509). Si alguna vez se fija una versión menor a 4.0.319, habría que usar `startFrom`.
