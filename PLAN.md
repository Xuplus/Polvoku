# Polvoku — Plan de implementación

Juego de lógica estático, offline-first, estilo "Murdoku" (Sudoku de asesinatos)
pero sin muertos: alguien del grupo se ha liado con alguien de fuera y hay que
averiguar **quién** y **dónde**.

## Decisiones técnicas

| Tema | Decisión | Motivo |
| --- | --- | --- |
| Build | Vite + TypeScript + Preact | Bundle pequeño, JSX cómodo, sin runtime pesado |
| Rutas | Hash routing (`#/play/p01`, `#/editor`, `#/p/<código>`) + `editor/index.html` que redirige | Funciona en cualquier sub-ruta sin reglas de servidor |
| Paths | `base: './'` | El build funciona en `/Polvoku/`, `/polvoku/` o la raíz sin cambios |
| Offline | Service worker propio generado en el build (plugin Vite) | Sin dependencias, precache total, caché con prefijo `polvoku-` |
| Datos | `theme/*.json` (config), `puzzles/*.json` (un JSON por caso + `index.json`) | Editable desde el móvil en GitHub |
| Estado | `localStorage` con claves `polvoku:v1:*` | No choca con otros juegos del mismo origen |
| Compartir | Puzzle → JSON → deflate (fflate) → base64url en el hash | Sin servidor |
| Scripts | `tsx` para `scripts/*.ts` | Reutilizan el mismo motor que la app |
| Tests | Vitest | Motor, solver, storage, codec y validación de los 40 casos |

## Arquitectura

```
theme/            Config editable (cast, víctimas, compañeros, lugares, objetos)
puzzles/          index.json + pNN.json (generados y verificados)
src/engine/       Motor puro (sin DOM): tipos, modelo, reglas, pistas, solver, lógica
src/i18n/         Diccionarios de UI y plantillas de texto (es primario, en preparado)
src/storage/      Persistencia versionada, export/import, migraciones
src/app/          App de jugador (Preact)
src/editor/       Editor (Preact, carga diferida) + worker de análisis
scripts/          generate.ts, validate.ts, make-icons.ts
tests/            Vitest
```

### Motor (`src/engine`)
- `types.ts` — tipos de puzzle, pistas, reglas personales y tema.
- `theme.ts` — carga/valida la config y resuelve ids → entidades.
- `model.ts` — compila puzzle + tema a un modelo indexado (celdas, regiones, bloqueos, objetos, compañeros).
- `rules.ts` — reglas personales: aplicabilidad por hora del día, satisfacibilidad y compilación a restricciones.
- `clues.ts` — evaluación de pistas sobre una solución y compilación a restricciones.
- `constraints.ts` — forma común de restricciones: unarias (máscaras de celdas), binarias (predicado) y de conteo por región (regla del culpable, `alone`, `regionCount`).
- `solver.ts` — backtracking con propagación (singles, filas/columnas ocultas, forward checking). Devuelve nº de soluciones (para en 2) y la solución. También búsqueda aleatoria sembrada (para el generador).
- `logic.ts` — solver paso a paso con niveles de deducción humanos. Sirve para "El Chivato" (pistas) y para puntuar la dificultad por el nivel más alto necesario.
- `validate.ts` — validación estructural y de reglas del juego (≤1 discoteca, horarios, etc.).
- `text.ts` — genera frases de pistas y reglas desde plantillas por idioma: el texto sale de la estructura, así que nunca contradice la lógica.
- `share.ts` — codificar/decodificar puzzles para la URL.

### Reglas del juego (implementadas exactamente)
- Cuadrícula N×N (4–9), N personas: 1 víctima + N−1 amigos; una persona por fila y columna.
- Hora del día `dia`/`noche`; regiones (escala local = zonas de un sitio; escala pueblo = cada región es un sitio).
- Objetos ocupables o bloqueantes, pueden ocupar varias celdas, con categorías (p. ej. `tech`).
- Compañeros (Tokyo) ocupan una celda: nadie puede estar ahí; no cuentan para filas/columnas ni para el culpable.
- "Al lado de X" = ortogonalmente adyacente **y** en la misma región. "En X" = en una celda que contiene X.
- Máx. una discoteca por puzzle y solo de noche.
- El culpable es el único amigo en la región de la víctima. Es una regla conocida por el jugador y el solver la usa.
- Todo puzzle válido tiene exactamente una solución y un culpable.

### Pistas estructuradas
`inRegion`, `notInRegion`, `on`, `notOn`, `beside`, `notBeside`, `row`, `col`,
`sameRegion`, `notSameRegion`, `direction` (N/S/E/O, distancia opcional),
`alone`, `regionCount`. Objetivos de `on`/`beside`: tipo de objeto, categoría o compañero.

### Niveles de deducción (solver lógico)
1. Aplicar pista/regla directa; persona con una sola casilla.
2. Fila/columna con un solo candidato; fila/columna con un solo hueco; persona confinada a una fila/columna; pistas binarias con un lado ya fijado; conteos de región evidentes.
3. Consistencia de pistas binarias con ambos lados libres; regla del culpable/conteos analizando las regiones posibles de la víctima.
4. Subconjuntos (Hall: parejas/tríos de personas que se reparten filas/columnas) y "X-wing" de huecos.
5. Hipótesis: suponer una casilla, propagar con 1–4 y descartarla si lleva a contradicción.

Dificultad: fácil ≤2, media 3, difícil 4, experto 5.

## Hitos

1. ✅ **Config + motor + solver + tests** — esquemas de `theme/`, motor completo, Vitest.
2. ✅ **App de jugador + storage** — selector de niveles, fichas, tablero SVG, picker, marcas, deshacer/rehacer, chivato, temporizador, acusación, resultados, logros, Alberto, export/import.
3. ✅ **PWA + despliegue** — manifest, iconos, service worker, workflow de GitHub Pages.
4. ✅ **Editor** — pintar regiones, objetos, compañeros, reparto, pistas por formulario, panel en vivo (worker), avisos, dificultad, playtest, compartir, borradores.
5. ✅ **Generador + 40 casos** — `scripts/generate.ts` sembrable, plan de curva, balance, textos, test de CI.

## Generador (solución primero)
1. Elegir hora, escala y lugares (según el plan del caso).
2. Construir el layout (particiones tipo habitaciones o manzanas, objetos típicos de cada zona/lugar).
3. Elegir víctima y amigos cuyas reglas encajen (y el culpable planificado).
4. Colocar a todos (búsqueda aleatoria sembrada con todas las reglas + regla del culpable). Colocar a Tokyo si sale Chechu.
5. Enumerar todas las pistas verdaderas.
6. Añadir pistas de forma voraz guiada por contraejemplos hasta que la solución sea única.
7. Podar pistas redundantes.
8. Puntuar la dificultad con el solver lógico; reintentar o añadir pistas de ayuda hasta encajar en el objetivo.

Curva: 10 fáciles (5–6), 15 medias (6–7), 10 difíciles (7–8), 5 expertos (8–9).
Cada paso introduce un tipo de pista o un personaje con regla. Alberto: 3 apariciones (nunca en las 10 primeras), culpable una vez.
Balance registrado en `puzzles/distribution.md`.

## CI
- `npm test` (Vitest) incluye la validación de todos los casos con la config ACTUAL:
  ≠1 solución, ≠1 culpable, pistas falsas, reglas personales violadas, >1 discoteca, límites de Alberto → falla.
- El workflow de Pages ejecuta tests antes de desplegar.
- Workflow manual "Regenerar casos" para rehacer solo los casos que la config haya invalidado.
