/**
 * English dictionary (partial). Missing keys fall back to Spanish.
 * Add keys here to translate; see src/i18n/es.ts for the full list.
 */
import ui from './en.ui';

const en: Record<string, string | string[]> = {
  ...ui,
  'clue.inRegion': ['{p} was {enRegion}. Half the group saw it.'],
  'clue.notInRegion': ['{p} swears they never set foot {enRegion}. Sure.'],
  'clue.on': ['{p} ended up {onThing}. Suspicious.'],
  'clue.notOn': ['{p} was never {onThing}. Allegedly.'],
  'clue.beside': ['{p} was next to {thing}. As usual.'],
  'clue.notBeside': ['{p} was not next to {thing}.'],
  'clue.row': ['{p} was in {row}.'],
  'clue.col': ['{p} was in {col}.'],
  'clue.sameRegion': ['{a} and {b} were in the same area. Cosy.'],
  'clue.notSameRegion': ['{a} and {b} were in different areas.'],
  'clue.direction': ['{a} was {dir} {b}… on the map, dirty mind.'],
  'clue.directionAdjacent': ['{a} was right {dirAdj} {b}… on the map.'],
  'clue.directionDistance': ['{a} was exactly {dist} {dir} {b}.'],
  'clue.alone': ['Nobody else was in {p}\'s area.'],
  'clue.regionCount0': ['Nobody was {enRegion}.'],
  'clue.regionCount1': ['Exactly one person was {enRegion}.'],
  'clue.regionCountN': ['{n} people were {enRegion}.'],
  'dir.N': 'above',
  'dir.S': 'below',
  'dir.E': 'to the right of',
  'dir.W': 'to the left of',
  'dirAdj.N': 'above',
  'dirAdj.S': 'below',
  'dirAdj.E': 'to the right of',
  'dirAdj.W': 'to the left of',
  'dist.one.row': 'one row',
  'dist.one.col': 'one column',
  'dist.many.row': '{n} rows',
  'dist.many.col': '{n} columns',
  'row.first': 'the first row',
  'row.last': 'the last row',
  'row.n': 'row {n}',
  'col.first': 'the first column',
  'col.last': 'the last column',
  'col.n': 'column {n}',
  'win': ['🔥 Busted! {culprit} and {victim} {enRegion}. We all knew it.'],
  'wrong': ['False accusation. Go apologise in the group chat.'],
  'intro.default': 'Who hooked up with {victim}? The group demands answers.',
};

export default en;
