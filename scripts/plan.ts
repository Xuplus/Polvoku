/**
 * The 40 cases: difficulty curve, who/where/when, and the flavour text.
 * Generation is solution-first and seeded, so editing a line here and running
 * `npm run generate -- --only pNN` only changes that case.
 *
 * Text rules (see CLAUDE.md): Spanish group-chat tone, no invented facts about real
 * people (only theme/ rules and lore), no gendered adjectives for people, and names via
 * placeholders: {victim}, {name:id}, {loc:id}. Intros never name the culprit.
 */
import type { CaseSpec } from '../src/engine/genlib';
import type { ClueType } from '../src/engine/types';

/** Clue types every case may use from the start. */
export const BASE_TYPES: ClueType[] = ['inRegion', 'row', 'col'];

export const PLAN: CaseSpec[] = [
  // ---------------- Fácil (5×5–6×6) ----------------
  {
    id: 'p01', difficulty: 'easy', size: 5, time: 'dia', scale: 'venue', locations: ['elnuevos'],
    occasion: 'Un martes cualquiera', victim: 'wifi', culprit: 'morci', introduces: 'inRegion',
    title: 'Un martes cualquiera',
    intro: 'Buenos días a todos menos a una persona. Ayer era un martes tranquilo en {loc:elnuevos} y aun así alguien se lio con {victim}. Tenemos el plano, tenemos las pistas y no tenemos vergüenza. 🕵️',
  },
  {
    id: 'p02', difficulty: 'easy', size: 5, time: 'noche', scale: 'venue', locations: ['pams'],
    occasion: 'Viernes en Pam\'s', victim: 'cuca', culprit: 'frank', introduces: 'notInRegion',
    title: 'Solo una caña',
    intro: 'Lo de siempre: viernes en {loc:pams}, «solo una y me voy». A las tres alguien había pillado cacho con {victim} y nadie suelta prenda. Se abre investigación. 🍻',
  },
  {
    id: 'p03', difficulty: 'easy', size: 5, time: 'dia', scale: 'venue', locations: ['restaurante'],
    occasion: 'Comida de domingo', victim: 'xoxa', culprit: 'xoxe', introduces: 'beside',
    title: 'Entre el segundo y el chupito',
    intro: 'Íbamos a comer tranquilos en {loc:restaurante}. Íbamos. Entre el segundo plato y el chupito alguien se lio con {victim}. El camarero sabe más que nosotros. 🍝',
  },
  {
    id: 'p04', difficulty: 'easy', size: 5, time: 'noche', scale: 'venue', locations: ['elnuevos'],
    occasion: 'Cumpleaños', victim: 'granjera', culprit: 'carmen', introduces: 'on',
    title: 'Sopla las velas',
    intro: 'Anoche, cumpleaños en {loc:elnuevos}: tarta, velas, «cumpleaños feliz» desafinado… y alguien que acabó liándose con {victim}. Que hable el plano. 🎂',
  },
  {
    id: 'p05', difficulty: 'easy', size: 6, time: 'dia', scale: 'town', locations: ['plazamayor', 'pams', 'parque', 'callemayor'],
    occasion: 'Vermú', victim: 'wifi', culprit: 'lucia', featuring: ['chechu'], introduces: 'chechu',
    title: 'Vermú con perro',
    intro: 'Mañana de vermú: {loc:plazamayor}, {loc:pams} y vuelta por el parque. Tokyo vino, claro, porque {name:chechu} no va a ningún sitio sin Tokyo 🐕. Entre caña y caña, alguien se lio con {victim}.',
  },
  {
    id: 'p06', difficulty: 'easy', size: 5, time: 'noche', scale: 'venue', locations: ['plazamayor'],
    occasion: 'Fiestas del pueblo', victim: 'cuca', culprit: 'angela', introduces: 'sameRegion',
    title: 'Verbena y disimulo',
    intro: 'Fiestas en {loc:plazamayor}: orquesta, verbena y una cola enorme en los soportales. Alguien del grupo triunfó con {victim} y aquí nadie ha visto nada. Ya. 🎺',
  },
  {
    id: 'p07', difficulty: 'easy', size: 6, time: 'dia', scale: 'venue', locations: ['gym'],
    occasion: 'Lunes de propósitos', victim: 'xoxa', culprit: 'denis', introduces: 'notOn',
    title: 'Propósitos de lunes',
    intro: 'Lunes, gimnasio, propósitos nuevos… y alguien que en vez de hacer sentadillas se lio con {victim} en {loc:gym}. Eso también es cardio, supongo. 🏋️',
  },
  {
    id: 'p08', difficulty: 'easy', size: 6, time: 'noche', scale: 'venue', locations: ['elnuevos'],
    occasion: 'Torneo de videojuegos', victim: 'granjera', culprit: 'pinchi', featuring: ['anton'], introduces: 'anton',
    title: 'Game over',
    intro: 'Torneo de videojuegos en {loc:elnuevos}. {name:anton} no se despegó de las pantallas, como siempre 💻. Mientras tanto, alguien se lio con {victim} y el marcador del grupo echa humo.',
  },
  {
    id: 'p09', difficulty: 'easy', size: 6, time: 'dia', scale: 'town', locations: ['plazazapatero', 'restaurante', 'calleancha', 'parque'],
    occasion: 'Domingo de resaca', victim: 'wifi', culprit: 'david', introduces: 'notBeside',
    title: 'Gafas de sol a las doce',
    intro: 'Domingo, resaca, gafas de sol. Paseo por {loc:plazazapatero} y comida en {loc:restaurante}. Hasta con resaca hay quien pilla cacho: {victim} y alguien del grupo. ¿Quién? 🥴',
  },
  {
    id: 'p10', difficulty: 'easy', size: 6, time: 'dia', scale: 'venue', locations: ['gym'],
    occasion: 'Día de pierna', victim: 'cuca', culprit: 'disi', featuring: ['daero'], introduces: 'daero',
    title: 'Hábitat natural',
    intro: '{name:daero} lo tiene claro: de día en el gym, de noche en la discoteca. Hoy tocaba gym y alguien aprovechó para liarse con {victim} en {loc:gym}. Sudor, sí. Vergüenza, ninguna. 💪',
  },

  // ---------------- Media (6×6–7×7) ----------------
  {
    id: 'p11', difficulty: 'medium', size: 6, time: 'noche', scale: 'venue', locations: ['zooco'],
    occasion: 'Halloween', victim: 'xoxa', culprit: 'jotabelmon', introduces: 'direction',
    title: 'Truco o kiki',
    intro: 'Halloween en {loc:zooco}. Todo el mundo disfrazado, así que nadie sabe con quién habló. Bueno, alguien sí: quien se lio con {victim}. 🎃 La careta no te va a salvar.',
  },
  {
    id: 'p12', difficulty: 'medium', size: 6, time: 'dia', scale: 'town', locations: ['plazacastelar', 'pams', 'callejon', 'aparcamiento'],
    occasion: 'Puente de mayo', victim: 'granjera', culprit: 'eljavier', introduces: 'alone',
    title: 'Puente largo',
    intro: 'Puente de mayo, el pueblo medio vacío y nosotros dando vueltas entre {loc:plazacastelar} y {loc:pams}. Alguien echó un kiki con {victim}. Tres días de puente dan para mucho. 🌼',
  },
  {
    id: 'p13', difficulty: 'medium', size: 6, time: 'noche', scale: 'venue', locations: ['restaurante'],
    occasion: 'Cena de Navidad del grupo', victim: 'wifi', culprit: 'primo', introduces: 'notSameRegion',
    title: 'Amigo invisible',
    intro: 'Cena de Navidad del grupo en {loc:restaurante}. Amigo invisible, turrón y alguien que se lio con {victim} entre el postre y los cafés. El regalo más comentado del año. 🎄',
  },
  {
    id: 'p14', difficulty: 'medium', size: 7, time: 'noche', scale: 'town', locations: ['plazamayor', 'elnuevos', 'callemayor', 'fomo'],
    occasion: 'Nochevieja', victim: 'cuca', culprit: 'chechu', featuring: ['alberto'], introduces: 'alberto',
    title: 'Uvas y rumores',
    intro: 'Feliz año 🥂 Uvas en {loc:plazamayor}, fiesta en {loc:fomo} y, entre medias, un rumor que corre por el grupo: dicen que han visto a {name:alberto}. Ah, y alguien se lio con {victim}. Prioridades.',
  },
  {
    id: 'p15', difficulty: 'medium', size: 6, time: 'dia', scale: 'venue', locations: ['plazazapatero'],
    occasion: 'Mercadillo', victim: 'xoxa', culprit: 'anton', introduces: 'regionCount',
    title: 'Fruta y cotilleo',
    intro: 'Mañana de mercadillo en {loc:plazazapatero}. Fuimos a por fruta y volvimos con cotilleo: alguien se lio con {victim} en algún rincón de la plaza. Cuenta bien quién había en cada sitio. 🍓',
  },
  {
    id: 'p16', difficulty: 'medium', size: 7, time: 'noche', scale: 'venue', locations: ['vibra'],
    occasion: 'Cumpleaños sorpresa', victim: 'granjera', culprit: 'daero',
    title: 'La sorpresa era otra',
    intro: 'Cumpleaños sorpresa en {loc:vibra}. La sorpresa fue otra: alguien acabó liándose con {victim}. ¿En la pista? ¿En el reservado? Para eso estás tú. 🎉',
  },
  {
    id: 'p17', difficulty: 'medium', size: 6, time: 'dia', scale: 'venue', locations: ['pams'],
    occasion: 'Partido en la tele', victim: 'wifi', culprit: 'morci',
    title: 'Fuera de juego',
    intro: 'Partido en la tele de {loc:pams}. Gritos, cañas y, en el descanso, alguien que se lio con {victim}. El resultado no lo recuerda nadie. ⚽',
  },
  {
    id: 'p18', difficulty: 'medium', size: 7, time: 'dia', scale: 'town', locations: ['gym', 'plazamayor', 'restaurante', 'calleancha', 'parque'],
    occasion: 'Domingo saludable', victim: 'cuca', culprit: 'frank', featuring: ['daero'],
    title: 'Vida sana (más o menos)',
    intro: 'Domingo saludable: {loc:gym} por la mañana, vermú en {loc:plazamayor} y comida en {loc:restaurante}. Tanta vida sana y alguien terminó liándose con {victim}. Algo falla. 🏃',
  },
  {
    id: 'p19', difficulty: 'medium', size: 6, time: 'noche', scale: 'venue', locations: ['elnuevos'],
    occasion: 'Noche de pelis', victim: 'xoxa', culprit: 'xoxe',
    title: 'Nadie vio el final',
    intro: 'Plan tranquilo: pelis y sofá en {loc:elnuevos}. Tranquilo para todos menos para quien se lio con {victim} a mitad de la peli. Nadie se enteró del final. 🍿',
  },
  {
    id: 'p20', difficulty: 'medium', size: 7, time: 'noche', scale: 'town', locations: ['pams', 'plazacastelar', 'callejon', 'zooco'],
    occasion: 'San Juan', victim: 'granjera', culprit: 'carmen',
    title: 'Deseo concedido',
    intro: 'San Juan: hoguera, deseos y saltos. Ronda por {loc:plazacastelar} y {loc:pams}, y cierre en {loc:zooco}. Alguien pidió un deseo y se le cumplió con {victim}. 🔥',
  },
  {
    id: 'p21', difficulty: 'medium', size: 6, time: 'dia', scale: 'venue', locations: ['restaurante'],
    occasion: 'Boda', victim: 'wifi', culprit: 'lucia',
    title: 'Que vivan los novios',
    intro: 'Boda de unos conocidos en {loc:restaurante}. Barra libre, primos lejanos y alguien del grupo liándose con {victim} durante el baile. Los novios ni se enteraron. 💍',
  },
  {
    id: 'p22', difficulty: 'medium', size: 7, time: 'noche', scale: 'venue', locations: ['plazamayor'],
    occasion: 'Verbena', victim: 'cuca', culprit: 'angela',
    title: 'Pasodoble',
    intro: 'Verbena en {loc:plazamayor}. Pasodobles, churros y alguien que pilló cacho con {victim} mientras la orquesta tocaba lo de siempre. El pueblo entero habla. 🪗',
  },
  {
    id: 'p23', difficulty: 'medium', size: 7, time: 'dia', scale: 'town', locations: ['plazazapatero', 'elnuevos', 'aparcamiento', 'parque', 'pams'],
    occasion: 'Mudanza', victim: 'xoxa', culprit: 'denis',
    title: 'Cajas y cinta americana',
    intro: 'Ayudar en una mudanza: cajas, cinta americana y la promesa de unas cervezas. Entre {loc:elnuevos}, el aparcamiento y {loc:pams}, alguien se lio con {victim}. 📦',
  },
  {
    id: 'p24', difficulty: 'medium', size: 6, time: 'noche', scale: 'venue', locations: ['fomo'],
    occasion: 'Carnaval', victim: 'granjera', culprit: 'pinchi',
    title: 'Con peluca y todo',
    intro: 'Carnaval en {loc:fomo}. Mucho disfraz, poca dignidad y alguien que se lio con {victim} sin quitarse la peluca. 🎭',
  },
  {
    id: 'p25', difficulty: 'medium', size: 7, time: 'dia', scale: 'venue', locations: ['gym'],
    occasion: 'Clase de spinning', victim: 'wifi', culprit: 'david',
    title: 'Pedaleo directo',
    intro: 'Clase de spinning a las nueve en {loc:gym}. Música alta, luces raras y alguien que pedaleó directo hacia {victim}. 🚴',
  },

  // ---------------- Difícil (7×7–8×8) ----------------
  {
    id: 'p26', difficulty: 'hard', size: 7, time: 'noche', scale: 'venue', locations: ['pams'],
    occasion: 'Viernes en Pam\'s', victim: 'cuca', culprit: 'disi',
    title: 'Hoy me voy pronto',
    intro: 'Otro viernes en {loc:pams}. «Hoy me voy pronto», dijo todo el mundo. A las cuatro seguíamos allí y alguien se había liado con {victim}. Clásico. 🍺',
  },
  {
    id: 'p27', difficulty: 'hard', size: 7, time: 'dia', scale: 'town', locations: ['plazamayor', 'restaurante', 'gym', 'callemayor', 'parque'],
    occasion: 'Ruta del vermú', victim: 'xoxa', culprit: 'jotabelmon', featuring: ['alberto'],
    title: 'Se busca leyenda',
    intro: 'Ruta del vermú por el pueblo. Corre la voz: {name:alberto} anda por aquí 🦄. Mientras medio grupo buscaba a la leyenda, alguien se lio con {victim}.',
  },
  {
    id: 'p28', difficulty: 'hard', size: 8, time: 'noche', scale: 'venue', locations: ['zooco'],
    occasion: 'Nochevieja', victim: 'granjera', culprit: 'eljavier',
    title: 'Las 00:01',
    intro: 'Nochevieja en {loc:zooco}. Matasuegras, confeti y, a las 00:01, alguien liándose con {victim}. Año nuevo, mismas costumbres. 🎆',
  },
  {
    id: 'p29', difficulty: 'hard', size: 7, time: 'dia', scale: 'venue', locations: ['elnuevos'],
    occasion: 'Un martes cualquiera', victim: 'wifi', culprit: 'primo',
    title: 'Otro martes',
    intro: 'Otro martes en {loc:elnuevos}. Nadie había quedado. Aparecimos todos. Y alguien acabó liándose con {victim}. Los martes ya no son lo que eran. 📅',
  },
  {
    id: 'p30', difficulty: 'hard', size: 8, time: 'noche', scale: 'town', locations: ['elnuevos', 'plazacastelar', 'callejon', 'aparcamiento', 'vibra'],
    occasion: 'Halloween', victim: 'cuca', culprit: 'chechu',
    title: 'Ni truco ni trato',
    intro: 'Halloween: truco o trato por el pueblo, previa en {loc:elnuevos} y fiesta en {loc:vibra}. Alguien se lio con {victim} y esta vez el susto fue para el grupo. 👻',
  },
  {
    id: 'p31', difficulty: 'hard', size: 7, time: 'noche', scale: 'venue', locations: ['restaurante'],
    occasion: 'Cena de despedida', victim: 'xoxa', culprit: 'anton',
    title: 'La última cena',
    intro: 'Cena de despedida en {loc:restaurante}: alguien se va a vivir fuera y lo celebramos como si no hubiera mañana. Hubo mañana. Y hubo quien se lio con {victim}. ✈️',
    // TODO lore: who is moving away (if it's a real story, put it in cast.json lore first)
  },
  {
    id: 'p32', difficulty: 'hard', size: 8, time: 'dia', scale: 'town', locations: ['pams', 'plazazapatero', 'calleancha', 'parque', 'gym'],
    occasion: 'Fiestas patronales', victim: 'granjera', culprit: 'jayc', featuring: ['daero'],
    title: 'Día del patrón',
    intro: 'Fiestas patronales. Gimnasio por la mañana para los valientes, vermú en {loc:plazazapatero}, cañas en {loc:pams}… y alguien que se lio con {victim}. 🎊',
  },
  {
    id: 'p33', difficulty: 'hard', size: 7, time: 'noche', scale: 'venue', locations: ['fomo'],
    occasion: 'Cumpleaños', victim: 'wifi', culprit: 'daero',
    title: 'Media hora desaparecidos',
    intro: 'Cumpleaños en {loc:fomo}. Tarta en el reservado, chupitos en la barra y alguien que desapareció con {victim} durante media hora. ¿Quién? 🎂',
  },
  {
    id: 'p34', difficulty: 'hard', size: 8, time: 'dia', scale: 'venue', locations: ['plazamayor'],
    occasion: 'Mercado medieval', victim: 'cuca', culprit: 'frank',
    title: 'Hidromiel',
    intro: 'Mercado medieval en {loc:plazamayor}: hidromiel, halcones y medio pueblo disfrazado de época. Alguien se lio con {victim} como en los viejos tiempos. 🏰',
  },
  {
    id: 'p35', difficulty: 'hard', size: 8, time: 'noche', scale: 'town', locations: ['plazamayor', 'pams', 'restaurante', 'callemayor', 'zooco'],
    occasion: 'Noche de verano', victim: 'xoxa', culprit: 'xoxe',
    title: 'Calor',
    intro: 'Noche de verano: cena en {loc:restaurante}, copa en {loc:pams} y cierre en {loc:zooco}. Calor, mucho calor. Alguien se lio con {victim} y el grupo exige respuestas. ☀️',
  },

  // ---------------- Experto (8×8–9×9) ----------------
  {
    id: 'p36', difficulty: 'expert', size: 8, time: 'noche', scale: 'venue', locations: ['vibra'],
    occasion: 'Aniversario del grupo', victim: 'granjera', culprit: 'carmen',
    title: 'Aniversario',
    intro: 'Aniversario del grupo en {loc:vibra}: años de quedar, de audios de cuatro minutos y de cotilleos. Y como regalo, uno nuevo: alguien se lio con {victim}. 🥳',
  },
  {
    id: 'p37', difficulty: 'expert', size: 9, time: 'dia', scale: 'town', locations: ['plazamayor', 'plazazapatero', 'plazacastelar', 'pams', 'restaurante', 'parque'],
    occasion: 'La gran ruta', victim: 'wifi', culprit: 'lucia',
    title: 'La gran ruta',
    intro: 'La gran ruta: tres plazas, {loc:pams}, {loc:restaurante} y el parque. Doce horas, un móvil sin batería y alguien que se lio con {victim}. Mapa en mano. 🗺️',
  },
  {
    id: 'p38', difficulty: 'expert', size: 8, time: 'noche', scale: 'town', locations: ['elnuevos', 'pams', 'callemayor', 'fomo', 'plazacastelar'],
    occasion: 'La noche de la leyenda', victim: 'cuca', culprit: 'alberto', featuring: ['alberto'],
    title: 'La leyenda',
    intro: 'Esta noche solo se habla de una cosa: {name:alberto} ha vuelto ✨. {loc:fomo}, {loc:pams}, la calle… todo el mundo jura haber coincidido con la leyenda. Y alguien se lio con {victim}. ¿Coincidencia? 🦄',
  },
  {
    id: 'p39', difficulty: 'expert', size: 9, time: 'noche', scale: 'venue', locations: ['vibra'],
    occasion: 'Fiesta de la espuma', victim: 'xoxa', culprit: 'angela',
    title: 'Espuma hasta las rodillas',
    intro: 'Fiesta de la espuma en {loc:vibra}. Espuma hasta las rodillas, nadie veía nada y aun así alguien se lio con {victim}. Puro instinto. 🫧',
  },
  {
    id: 'p40', difficulty: 'expert', size: 9, time: 'dia', scale: 'town', locations: ['gym', 'elnuevos', 'restaurante', 'plazamayor', 'calleancha', 'parque'],
    occasion: 'Final de temporada', victim: 'granjera', culprit: 'jayc',
    title: 'Final de temporada',
    intro: 'Último día de temporada: gimnasio, comida, plaza, parque y {loc:elnuevos} para cerrar. Cuarenta casos después seguimos igual: alguien se lio con {victim}. 🏁',
  },
];
