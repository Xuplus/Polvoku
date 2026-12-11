# CLAUDE.md — guía para trabajar en Polvoku

Polvoku es un juego de lógica estático (PWA, sin backend) estilo Murdoku: averiguar
qué amigo del grupo se ha liado con una persona de fuera ("víctima") y dónde.
UI y contenido en español; capa i18n preparada para inglés.

## Comandos
- `npm run dev` — servidor de desarrollo de Vite.
- `npm test` — Vitest (motor, solver, storage, codec y **validación de todos los casos**).
- `npm run typecheck` — `tsc --noEmit`.
- `npm run validate` — valida `theme/*.json` y `puzzles/*.json` con la config actual.
- `npm run generate` — regenera los 40 casos (sembrado y reproducible). `-- --only-invalid` rehace solo los rotos; `-- --only p07` uno concreto.
- `npm run build` — build estático en `dist/` (incluye `sw.js` generado).
- `npm run icons` — regenera los PNG de `public/icons/` y el icono de Android (usa el Chromium de Playwright).
- `npm run android:web` — build del juego para la app (`--mode android`, sin service worker) en `android/app/src/main/assets/www/`.
- `npm run android:apk` — lo anterior + `./gradlew assembleRelease` (necesita JDK 17+ y Android SDK). En CI: workflow «Android APK».

## Estructura
- `theme/` — config editable (cast, victims, companions, locations, objects). Es el **único** sitio con nombres reales.
- `puzzles/` — `index.json` + `pNN.json`. Generados por `scripts/generate.ts`; nunca se editan a mano sin pasar `npm run validate`.
- `src/engine/` — motor puro, sin DOM. Lo comparten app, editor, scripts y tests.
  - `constraints.ts` compila reglas personales + pistas + regla del culpable a restricciones unarias/binarias/de conteo.
  - `solver.ts` cuenta soluciones (backtracking + propagación). `logic.ts` resuelve paso a paso por niveles (pistas del Chivato y dificultad).
  - `text.ts` genera todas las frases desde estructuras + plantillas de `src/i18n/`.
  - `check.ts` dice qué pistas/fichas contradice ya un tablero a medias (aviso «no cuadra»; no mira la solución).
  - `author.ts` sugiere pistas y elige pistas greedy + poda (lo usan el editor y el generador). `random.ts`: PRNG sembrado.
  - `genlib.ts` = generador «solución primero» (lo usan `scripts/generate.ts` y la app). `extra.ts` planifica casos generados en el dispositivo (caso del día, sin fin); `daily.ts` = fechas/ids (ligero, para pantallas).
- `src/app/` — app de jugador (Preact).
  - `play/` = pantalla de juego: `Play.tsx` (estado, historial, flujo), `gestures.ts` (tocar/arrastrar/mantener en plano y bandeja), `Tray.tsx`, `CluePanel.tsx`, `sheets.tsx` (hojas y diálogos), `focus.ts` (qué resalta cada pista).
  - `board.ts` = operaciones puras sobre el tablero. Las ✕ automáticas (`autoCrossed`) se derivan de las colocaciones y nunca se guardan; tachar una casilla borra sus notas.
  - `ui/` = capa «app»: `shell.ts` (sin zoom/selección/rebote, toque rápido, atrás de Android vía `window.__polvokuBack`), `backstack.ts` (Escape/atrás cierran lo último abierto), `haptics.ts`, `icons.tsx`, `Onboarding.tsx`.
  - `components/Screen.tsx` = barra de navegación con título grande + tab bar; `Modal.tsx` = hojas/diálogos/alertas (`useAlerts`, nunca `confirm()` del navegador).
  - `extra/` = caso del día y sin fin (`gen.worker.ts` genera, `routes.tsx` pantallas `#/hoy` y `#/sinfin/<dificultad>`).
- `src/editor/` — editor (carga diferida; `analysis.ts` corre en `analysis.worker.ts`; `draft.ts` reforma borradores).
- `src/storage/` — `localStorage` con prefijo `polvoku:v1:`; export/import y migraciones.
- `android/` — app Android mínima (Activity + WebView + `WebViewAssetLoader`) que empaqueta el build; puente nativo `PolvokuAndroid` (guardar ficheros, compartir). `polvoku-test.keystore` es una clave de prueba a propósito.
- `scripts/` — CLI en Node con `tsx`. `plan.ts` = los 40 casos (curva, culpables, títulos, intros); el generador vive en `src/engine/genlib.ts`; `sw-plugin.ts` + `sw-template.js` = service worker generado en el build.

## Reglas que no se pueden romper
- Todo puzzle publicado: 1 solución exacta, 1 culpable exacto, pistas verdaderas, reglas personales actuales cumplidas, ≤1 discoteca (solo de noche). El test `tests/puzzles.test.ts` lo comprueba.
- Alberto (legendario): 2–3 apariciones, nunca en los 10 primeros casos, culpable como mucho una vez.
- "Al lado de X" = adyacente ortogonal **y** misma región. "En X" = la celda contiene X.
- La regla del culpable (un único amigo comparte región con la víctima) es una restricción del juego que el solver usa.
- Texto y lógica salen de la misma pista estructurada: no escribir frases de pistas a mano en los JSON.
- Rutas relativas siempre (`base: './'`, hash routing). Nada de CDNs en runtime.
- Claves de `localStorage` siempre con prefijo `polvoku:v1:`; cachés del SW con prefijo `polvoku-`.

## Tono
Humor de grupo de WhatsApp entre adultos: pícaro, jerga de España, insinuación sin ser explícito, sin insultos.
No inventar datos personales de gente real: usar solo `rules` y `lore` de `theme/cast.json`.
Donde encajaría un chiste personal sin lore, bromear sobre la situación y dejar `// TODO lore`.
Las plantillas evitan concordancias de género de personas (no sabemos el género de cada uno).

## UX (tratarla como app, no como web)
- Nada de zoom, selección de texto, menú contextual ni rebote: lo instala `src/app/ui/shell.ts`. No añadir `user-select`/`touch-action` que lo rompan.
- Toques en el plano por gestos propios (`play/gestures.ts`); botones normales con `onClick` (el toque rápido de `shell.ts` los dispara al levantar el dedo).
- Todo lo que se abre (hoja, diálogo, modo) registra su cierre en `backstack.ts` para que Escape y el atrás de Android lo cierren.
- Confirmaciones con `confirm()` de `useApp()` (alerta propia), vibración con `haptic()`.
- Cada pantalla: `Screen` (o `navbar` propio) + contenido en `.scroll`; nunca scroll del `body`.

## Convenciones
- TypeScript estricto. Componentes Preact funcionales con hooks.
- Comentarios y mensajes de commit en inglés o español, pero el texto de UI siempre vía `t()`/`lt()`.
- Lo que dependa de plataforma (descargas, compartir) pasa por `src/app/platform.ts`: puente Android si existe, API web si no.
- Cambios en la config → `npm test` (detecta casos obsoletos) → si falla, `npm run generate -- --only-invalid`.
- `npm run generate` es reproducible: dos ejecuciones seguidas no cambian nada. Si tocas el generador, regenera todo y revisa `puzzles/distribution.md` (balance y avisos).
- Las intros nunca nombran al culpable (salvo legendarios); el test lo comprueba.
