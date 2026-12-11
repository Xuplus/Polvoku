# Polvoku 🔥

Puzzle de lógica estilo *Murdoku*, pero sin muertos: anoche alguien del grupo se lio
con alguien de fuera y toca averiguar **quién** y **dónde**.

- 40 casos verificados (fácil → experto), día y noche, en El Nuevos, el gym, el
  restaurante, Zooco/Fomo/Vibra, las plazas, Pam's y las calles del pueblo.
- Fichas de personajes con reglas permanentes (Daero, Chechu + Tokyo, Antón…).
- Alberto, legendario: sale muy pocas veces. Si lo ves, haz captura.
- "El Chivato": pistas paso a paso que explican el razonamiento.
- Editor de casos en `#/editor` (o `/editor/`) y casos compartibles por enlace.
- PWA instalable, funciona 100 % offline. Sin servidor, sin CDNs.

## Cómo se juega

- El plano es una cuadrícula N×N dividida en zonas. Hay N personas: la **víctima** y N−1 amigos.
- Cada fila y cada columna tiene exactamente una persona.
- Los objetos **bloqueantes** (barra, nevera, máquina de gym, fuente…) y los compañeros (Tokyo 🐕) no dejan poner a nadie en su casilla. Los **ocupables** (sofá, silla, banco, taburete…) sí.
- "Al lado de X" = casilla pegada (arriba/abajo/izquierda/derecha) **y en la misma zona**. "En X" = en una casilla con X.
- "Encima/debajo" hablan de filas; "izquierda/derecha", de columnas. "Justo encima" = exactamente una fila más arriba.
- El culpable es **el único amigo que comparte zona con la víctima**. Esa regla vale para deducir.
- Las reglas de las Fichas valen siempre, aunque no aparezcan como pista.
- Cuando el plano esté completo: **¡Pillado!** y señala al culpable.

Controles (pensados para el dedo):

| Gesto | Qué hace |
|---|---|
| Toca a alguien abajo y luego una casilla | Lo coloca (o lo mueve). Tocar su casilla otra vez lo quita. |
| Arrastra a alguien (de abajo o del plano) | Lo coloca o lo mueve; suéltalo fuera del plano para quitarlo. |
| Toca una casilla vacía | Pone/quita ✕ (y borra sus notas). Arrastra desde una vacía para tachar varias de golpe. |
| Mantén pulsada una casilla | Hoja con todo: quién cabe, notas a lápiz, ✕, vaciar. |
| Mantén pulsada a alguien abajo | Su ficha (reglas personales). |
| Toca una pista | Resalta en el plano las casillas y personas de las que habla. Toca el círculo para tacharla. |
| ✏️ Notas | Con alguien elegido, tocar casillas apunta notas en vez de colocar. Sin nadie elegido, tocar una casilla abre su hoja para apuntar a varios. |
| ⋯ Menú | Borrar todas las ✕ o todas las notas (se puede deshacer), avisos y errores. |

Ayudas (todas se pueden apagar en Ajustes):
- **✕ automáticas**: al colocar a alguien se tachan su fila y su columna. No se guardan como ✕: salen de
  quién está colocado, así que se mueven con la persona (y desaparecen mientras la arrastras). Tocar una
  dice quién la provoca. Colocar también borra las notas de esa fila y columna y las de esa persona.
- **Avisar si algo no cuadra**: si lo colocado ya contradice una pista, una ficha o la regla del culpable,
  la pista se marca en naranja ⚠️ (y la persona en el plano y abajo). No mira la solución, solo lo escrito
  (`src/engine/check.ts`). «Marcar errores», en cambio, sí compara con la solución.
- **Con alguien en la mano**: se oscurecen las casillas donde no puede ir, se resaltan sus notas y sus
  pistas (las demás se atenúan).
- **Pantalla encendida** mientras juegas (se apaga tras 5 min sin tocar, en pausa o al terminar) y
  cronómetro que se puede ocultar.

La línea encima de la gente dice siempre qué hará el siguiente toque. Hay deshacer/rehacer,
pausa (toca el cronómetro) y el Chivato. Con teclado: flechas, 1–9, Intro, X, N, U, H, Ctrl+Z.

## Caso del día y Sin fin

Además de los 40 casos de la historia, el juego fabrica casos en el propio móvil con el mismo
generador (en un worker, sin conexión):

- **Caso del día**: uno por fecha y sembrado con la fecha, así que todo el grupo tiene el mismo
  caso el mismo día (con la misma versión de la app). La dificultad va por día de la semana:
  lunes y martes fácil, miércoles y jueves media, viernes y sábado difícil, domingo experto.
  Cuenta rachas y deja copiar el resultado para pegarlo en el grupo.
- **Sin fin**: un caso nuevo de la dificultad que elijas, y otro al terminar.

Los casos generados cumplen las mismas reglas que los publicados (una solución, un culpable,
≤1 discoteca y solo de noche…), sin Alberto, y se guardan aparte del progreso de la historia
(`polvoku:v1:extraCases`, `polvoku:v1:extraStats`).

## Desarrollo

Requisitos: Node 22+.

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # motor + validación de los 40 casos
npm run typecheck
npm run build        # genera dist/
npm run preview      # sirve dist/ para probar el build y el modo offline
```

## Editar el grupo desde el móvil (theme/*.json)

Toda la config vive en `theme/`. Es el **único** sitio donde aparecen nombres reales:
los casos solo guardan ids (`"chechu"`), así que si cambias un nombre o un emoji,
se actualiza en todos los casos automáticamente.

Desde GitHub en el móvil: abre el fichero → ✏️ → edita → *Commit changes*.
El workflow pasa los tests y, si todo está bien, publica la nueva versión.

### `theme/cast.json` (amigos) y `theme/victims.json` (víctimas)

```jsonc
{
  "id": "chechu",            // minúsculas, sin espacios. NO lo cambies si ya hay casos que lo usan
  "name": "Chechu",          // nombre visible
  "emoji": "🐾",
  "rarity": "normal",        // o "legendary" (Alberto)
  "rules": [ ... ],          // reglas personales (opcional)
  "lore": ["..."]            // datos reales para chistes (opcional; el juego solo usa lo que pongas aquí)
}
```

Las víctimas tienen el mismo formato pero no pueden tener reglas.

### Reglas personales

Cada regla puede llevar `when` para aplicarse solo de día o de noche, y `text` con la frase
graciosa de la Ficha. Tipos disponibles:

| Tipo | Campos | Significado |
| --- | --- | --- |
| `alwaysInType` | `locationType` | Siempre en un sitio de ese tipo (`local`, `gym`, `restaurant`, `nightclub`, `plaza`, `bar`, `street`, `park`) |
| `alwaysIn` | `location` | Siempre en ese sitio (id de `locations.json`) |
| `neverIn` | `location` | Nunca en ese sitio |
| `sameRegionAs` | `companion` o `person` | Siempre en la misma zona que el compañero/persona |
| `regionContainsCategory` | `category` | Siempre en una zona que tenga un objeto de esa categoría (`tech`, `asiento`…) |
| `alwaysOn` | `object` / `category` | Siempre encima de ese objeto |
| `alwaysBeside` | `object` / `category` / `companion` | Siempre al lado |
| `neverBeside` | `object` / `category` / `companion` / `person` | Nunca al lado |
| `neverSameRegionAs` | `person` | Nunca en la misma zona que esa persona |

Ejemplo (Daero):

```json
"rules": [
  { "type": "alwaysInType", "locationType": "nightclub", "when": { "time": "noche" }, "text": { "es": "De día en el gym, de noche en la discoteca." } },
  { "type": "alwaysInType", "locationType": "gym", "when": { "time": "dia" } }
]
```

⚠️ Cambiar reglas puede invalidar casos ya publicados (p. ej. si Morci pasa a "nunca en Pam's"
y había un caso con Morci en Pam's). Los tests lo detectan y el despliegue se para.
Arréglalo regenerando (ver abajo).

### `theme/companions.json`

Compañeros que ocupan una casilla (nadie puede ponerse ahí). Con `owner`, el generador lo coloca
siempre que sale su dueño.

### `theme/locations.json`

```jsonc
{
  "id": "pams", "name": "Pam's", "type": "bar", "emoji": "🍻",
  "times": ["dia", "noche"],          // cuándo puede salir
  "def": { "es": "Pam's" },           // cómo se nombra en frases ("en Pam's", "la Plaza Mayor"…)
  "zones": [                           // para casos a escala local (zonas dentro del sitio)
    { "id": "barra", "name": { "es": "barra" }, "g": "f", "objects": ["barra", "taburete"] }
  ],
  "objects": ["barra", "taburete"]     // objetos típicos cuando todo el sitio es una zona (escala pueblo)
}
```

`g` es el género gramatical del nombre de la zona (`m`, `f`, `mp`, `fp`) para poner bien
"el/la/los/las". Las discotecas (`nightclub`) solo pueden tener `"times": ["noche"]`.

### `theme/objects.json`

Tipos de objeto (`occupiable: true/false`), sus categorías y los tamaños que usa el generador.
`on` permite cambiar la frase de "estar en", p. ej. `"bajo {x}"` para la bola de discoteca.

## Casos: validar y regenerar

```bash
npm run validate                       # comprueba todo con la config ACTUAL
npm run generate                       # regenera los 40 casos (reproducible: misma config → mismos casos)
npm run generate -- --only-invalid     # solo rehace los casos que la config haya roto
npm run generate -- --only p07         # rehace un caso
npm run generate -- --seed 2024        # cambia la semilla global
```

El generador (`scripts/generate.ts` + `src/engine/genlib.ts`) trabaja «solución primero», caso a caso
según `scripts/plan.ts`:

1. Lee del plan la hora, la escala, los sitios, la víctima y el culpable.
2. Monta el plano: habitaciones rectangulares (dentro de un sitio) o manchas (por el pueblo), con
   objetos típicos de cada zona. Pone algo con pantalla si sale Antón y a Tokyo si sale Chechu.
3. Completa el reparto con quien lleve menos apariciones y cuyas reglas se puedan cumplir aquí.
4. Coloca a todos cumpliendo las reglas y con un único amigo en la zona de la víctima: el culpable
   del plan.
5. Enumera todas las pistas verdaderas (sin las que regalan la respuesta).
6. Añade la que más soluciones rivales descarta, penalizando repetir tipo, hasta que la solución
   es única.
7. Quita las que sobran.
8. Puntúa con el solver lógico. Si sale más difícil de lo pedido, añade pistas que lo bajen; si
   sale más fácil, prueba otra semilla.

Curva: 10 fáciles (5×5–6×6), 15 medias (6–7), 10 difíciles (7–8) y 5 de experto (8–9). Cada caso
de los primeros quince estrena un tipo de pista o un personaje con reglas (`introduces`, que el
juego muestra como consejo), y los tipos de pista solo se usan a partir de su estreno.

El reparto (apariciones, culpables, víctimas, sitios, dificultad y avisos) queda en
`puzzles/distribution.md`. Ahora mismo: cada amigo sale 13–14 veces y es culpable 2–3 veces;
cada víctima, 10 casos; Alberto sale en p14, p27 y p38 (culpable solo en p38).

Para cambiar un caso concreto (título, intro, culpable, sitios…), edita su línea en
`scripts/plan.ts` y ejecuta `npm run generate -- --only pNN`. Si quitas a alguien de `cast.json`,
el generador le busca sustituto en los casos donde era culpable.

Sin ordenador: en GitHub → *Actions* → **Regenerar casos** → *Run workflow*. Rehace los casos
inválidos y hace commit en la rama elegida.

El test de CI (`tests/puzzles.test.ts`) falla si algún caso tiene ≠1 solución o ≠1 culpable, una
pista falsa, viola una regla personal actual, tiene más de una discoteca, se rompen los límites de
Alberto, queda texto sin rellenar o la intro chiva al culpable. Además, `tests/hint.test.ts`
resuelve los 40 casos siguiendo solo al Chivato.

Los títulos e intros de cada caso están en `scripts/plan.ts`. Placeholders: `{victim}`,
`{name:id}`, `{loc:id}`.

## Editor

`#/editor` (o `/editor/`). Pestañas:

- **Caso**: título, intro (admite `{victim}`, `{name:id}`, `{loc:id}`), ocasión, día/noche, tamaño
  (4–9), escala (dentro de un sitio / por el pueblo) y sitios. Los que no abren a esa hora salen
  apagados.
- **Zonas**: elige una zona y pinta casillas tocando o arrastrando.
- **Cosas**: elige un objeto (primero los típicos del sitio; ⛔ = bloquea) o un compañero y toca una
  casilla. Toca un objeto puesto para moverlo o cambiarle el tamaño con los botones.
- **Gente**: víctima y amigos (los compañeros siguen a su dueño solos), sus reglas personales, y la
  *solución prevista* opcional: elige a alguien y toca su casilla, o «Rellenar con una solución
  posible».
- **Pistas**: lista con su frase y su forma formal, formulario para añadir, sugerencias (pistas
  verdaderas que descartan más soluciones rivales) y **Autocompletar pistas**, que añade pistas
  hasta dejar una sola solución y quita las que sobran (respeta las que hayas puesto tú).

El panel de estado se recalcula solo en un worker: número de soluciones (hasta 400), culpable si ya
está decidido, dificultad según el Chivato, si tu solución prevista cumple todo, avisos (reglas
imposibles, más de una discoteca, zonas partidas…) y «Marcar casillas dudosas».

Menú ☰: Probar, copiar enlace para jugar (`#/p/<código>`), exportar/importar JSON, caso nuevo,
borradores (se guardan solos en `polvoku:v1:editor:*`) y abrir un caso publicado para retocarlo.
Deshacer/rehacer arriba.

Para añadir un caso del editor al juego: exporta el JSON, guárdalo como `puzzles/pNN.json`,
añádelo a `puzzles/index.json` y pasa `npm run validate`.

## Progreso

Se guarda en `localStorage` con claves `polvoku:v1:*` (no choca con otros juegos del mismo
dominio). En Ajustes puedes exportar/importar el progreso como JSON.

## Despliegue

### GitHub Pages

La web se publica en **https://xuplus.github.io/Polvoku/** con `.github/workflows/deploy.yml`, que se
lanza en cada push a la rama por defecto (`claude/magical-bell-45u7o5`) y a mano desde
*Actions → Deploy a GitHub Pages → Run workflow*. Instala, pasa typecheck + tests + `validate`, construye y
publica. Los cambios que solo tocan `android/` o ficheros `.md` no la vuelven a publicar.

Configuración (una sola vez, en GitHub):
1. *Settings → Pages → Build and deployment → Source: **GitHub Actions***.
2. Si el job `deploy` falla con «Branch … is not allowed to deploy to github-pages due to environment
   protection rules»: *Settings → Environments → github-pages → Deployment branches and tags* y añade
   `claude/magical-bell-45u7o5` (o elige «No restriction»).
3. *Actions → Deploy a GitHub Pages → Run workflow* (o cualquier push) para la primera publicación.

Si cambias la rama por defecto (p. ej. a `main`), cambia también `branches:` en el `on: push` del workflow.

Otros workflows:
- `ci.yml`: tests y build en cualquier otra rama y en PRs.
- `android.yml`: construye el APK de prueba y lo deja como artefacto (ver «Android»).
- `regenerate.yml`: *Actions → Regenerar casos → Run workflow*. Rehace los casos que hayan quedado
  inválidos tras editar `theme/` y hace commit en la misma rama. Útil si editas desde el móvil.

### Service worker y offline

`npm run build` genera `dist/sw.js` con la lista de **todos** los ficheros del build (plugin en
`scripts/sw-plugin.ts`, plantilla en `scripts/sw-template.js`). Al instalarse lo precachea todo, así
que tras la primera visita se juega sin conexión. Cada build cambia la versión de la caché; cuando hay
versión nueva la app muestra el aviso «Hay una versión nueva. Toca para actualizar.». En `npm run dev` no se
registra.

### Mover a otro host o sub-ruta (p. ej. `elnuevos.es/polvoku/`)

Todo usa rutas relativas (`base: './'`) y hash routing, así que **el build no cambia**:

```bash
npm run build
# sube el CONTENIDO de dist/ a la carpeta que quieras, p. ej. elnuevos.es/polvoku/
```

- El service worker se registra con scope de su carpeta: no toca a los otros juegos del dominio.
- Sus cachés llevan prefijo `polvoku-` y el progreso usa `polvoku:v1:*`, así que no hay choques.
- Si cambias de dominio, el progreso no viaja solo: exporta en el viejo e importa en el nuevo (Ajustes).
- El servidor solo tiene que servir ficheros estáticos. Para `/editor` sin barra final, la mayoría
  de servidores redirigen a `/editor/` solos.

### Android: APK para probar (sin publicar nada)

`android/` es una app mínima (una Activity con un WebView) que lleva dentro el build del juego.
Funciona sin conexión y no necesita que la web esté publicada en ningún sitio.

- **Descargar**: GitHub → *Actions* → **Android APK** → la última ejecución → artefacto
  `polvoku-apk` (un .zip con el .apk dentro). Se genera solo cuando cambia el juego o la carpeta
  `android/`, o a mano con *Run workflow*.
- **Instalar**: abre el .apk en el móvil y permite «instalar apps desconocidas» para la app con la
  que lo abras (Archivos, Chrome…). Las versiones nuevas se instalan encima sin perder el progreso.
- **En local**: JDK 17+ y el Android SDK (vale el de Android Studio). Si no usas Android Studio,
  crea `android/local.properties` con `sdk.dir=/ruta/al/sdk`. Luego `npm run android:apk` y el
  APK queda en `android/app/build/outputs/apk/release/app-release.apk`.
- **Progreso**: la app guarda el suyo aparte del navegador. Para pasarlo de uno a otro: Ajustes →
  Exportar en uno e Importar en el otro (en la app abre el diálogo de «Guardar como»).
- **Firma**: `android/polvoku-test.keystore` es una clave **de prueba** subida a propósito (la
  contraseña está en `android/app/build.gradle.kts`) para que cualquier build, local o de CI,
  actualice la anterior. Para Google Play hay que crear una clave nueva y guardarla fuera del repo.
- **Depurar**: `cd android && ./gradlew assembleDebug` crea una variante aparte
  (`es.elnuevos.polvoku.debug`) que se puede inspeccionar desde `chrome://inspect`.
- En la app, compartir el resultado abre el menú de compartir de Android (WhatsApp, etc.). El
  enlace para jugar un caso del editor no aparece: solo tiene sentido con la web publicada.

Más adelante, con la web publicada en `elnuevos.es/polvoku/`, el manifest también sirve para una
TWA con Bubblewrap (`npx @bubblewrap/cli init --manifest https://elnuevos.es/polvoku/manifest.webmanifest`),
que necesita `/.well-known/assetlinks.json` en la raíz del dominio.

## Licencia y contenido

Todos los casos, textos y arte son originales. Los nombres son apodos del grupo de amigos.
