/**
 * Core data types for Polvoku. Everything here is plain JSON-serialisable data.
 * Real names only live in theme/*.json; puzzles reference characters by id.
 */

export type Lang = 'es' | 'en';
export type LocalizedText = string | Partial<Record<Lang, string>>;

export type TimeOfDay = 'dia' | 'noche';
export type Scale = 'venue' | 'town';
export type Difficulty = 'easy' | 'medium' | 'hard' | 'expert';
export const DIFFICULTIES: Difficulty[] = ['easy', 'medium', 'hard', 'expert'];

export type LocationType =
  | 'local'
  | 'gym'
  | 'restaurant'
  | 'nightclub'
  | 'plaza'
  | 'bar'
  | 'street'
  | 'park';

/** Grammatical gender/number of a Spanish noun (for articles). Never used for people. */
export type NounGender = 'm' | 'f' | 'mp' | 'fp';

// ---------------------------------------------------------------- theme

export interface RuleCondition {
  time?: TimeOfDay;
}

/** Target of beside/on style relations. Exactly one field should be set. */
export interface ThingRef {
  object?: string;
  category?: string;
  companion?: string;
}

interface RuleBase {
  when?: RuleCondition;
  /** Cheeky display text for the Ficha. */
  text?: LocalizedText;
}

export type PersonalRule = RuleBase &
  (
    | { type: 'alwaysInType'; locationType: LocationType }
    | { type: 'alwaysIn'; location: string }
    | { type: 'neverIn'; location: string }
    | { type: 'sameRegionAs'; companion?: string; person?: string }
    | { type: 'regionContainsCategory'; category: string }
    | ({ type: 'alwaysOn' } & ThingRef)
    | ({ type: 'alwaysBeside' } & ThingRef)
    | ({ type: 'neverBeside'; person?: string } & ThingRef)
    | { type: 'neverSameRegionAs'; person: string }
  );

export type PersonalRuleType = PersonalRule['type'];

export interface Character {
  id: string;
  name: string;
  emoji: string;
  rarity?: 'normal' | 'legendary';
  rules?: PersonalRule[];
  lore?: string[];
}

export interface Companion {
  id: string;
  name: string;
  emoji: string;
  owner?: string;
  lore?: string[];
}

export interface Zone {
  id: string;
  name: LocalizedText;
  g?: NounGender;
  /** Optional full definite phrase override, e.g. { es: "la pista" }. */
  def?: LocalizedText;
  objects?: string[];
}

export interface LocationDef {
  id: string;
  name: string;
  aka?: string[];
  type: LocationType;
  emoji: string;
  times: TimeOfDay[];
  /** Definite phrase, e.g. { es: "la Plaza Mayor" }. Defaults to the name. */
  def?: LocalizedText;
  zones: Zone[];
  /** Typical objects when the whole location is one region (town scale). */
  objects?: string[];
}

export interface ObjectCategory {
  id: string;
  /** Indefinite phrase used in clues, e.g. "algo con pantalla". */
  name: LocalizedText;
  /** Phrase for "on" clues, e.g. "con una pantalla delante". */
  on?: LocalizedText;
}

export interface ObjectType {
  id: string;
  name: LocalizedText;
  g?: NounGender;
  emoji: string;
  occupiable: boolean;
  categories?: string[];
  /** Override for the "on" phrase; {x} is the noun with article, e.g. { es: "bajo {x}" }. */
  on?: LocalizedText;
  /** Allowed [rows, cols] spans used by the generator. */
  spans?: [number, number][];
}

export interface ThemeData {
  cast: Character[];
  victims: Character[];
  companions: Companion[];
  locations: LocationDef[];
  objects: { categories: ObjectCategory[]; objects: ObjectType[] };
}

// ---------------------------------------------------------------- puzzle

export type Cell = [number, number]; // [row, col], row 0 = north/top

export type Direction = 'N' | 'S' | 'E' | 'W';

export type Clue =
  | { type: 'inRegion'; person: string; region: string }
  | { type: 'notInRegion'; person: string; region: string }
  | ({ type: 'on'; person: string } & ThingRef)
  | ({ type: 'notOn'; person: string } & ThingRef)
  | ({ type: 'beside'; person: string } & ThingRef)
  | ({ type: 'notBeside'; person: string } & ThingRef)
  | { type: 'row'; person: string; index: number }
  | { type: 'col'; person: string; index: number }
  | { type: 'sameRegion'; a: string; b: string }
  | { type: 'notSameRegion'; a: string; b: string }
  | { type: 'direction'; a: string; b: string; dir: Direction; distance?: number }
  | { type: 'alone'; person: string }
  | { type: 'regionCount'; region: string; count: number };

export type ClueType = Clue['type'];

export const CLUE_TYPES: ClueType[] = [
  'inRegion',
  'notInRegion',
  'on',
  'notOn',
  'beside',
  'notBeside',
  'row',
  'col',
  'sameRegion',
  'notSameRegion',
  'direction',
  'alone',
  'regionCount',
];

export interface PuzzleRegion {
  /** Single character used in regionGrid. */
  id: string;
  location: string;
  zone?: string;
  /** Optional display override. */
  label?: LocalizedText;
}

export interface PuzzleObject {
  type: string;
  cells: Cell[];
}

export interface PuzzleCompanion {
  id: string;
  cell: Cell;
}

export interface PuzzleRating {
  tier: number;
  steps: number;
  score: number;
}

export interface Puzzle {
  id: string;
  schema: 1;
  title: LocalizedText;
  /** Morning-after WhatsApp style intro. Placeholders: {victim}, {name:id}, {loc:id}. */
  intro: LocalizedText;
  difficulty: Difficulty;
  timeOfDay: TimeOfDay;
  occasion?: string;
  scale: Scale;
  locations: string[];
  size: number;
  regions: PuzzleRegion[];
  /** N strings of N characters; each character is a region id. */
  regionGrid: string[];
  objects: PuzzleObject[];
  companions: PuzzleCompanion[];
  victim: string;
  friends: string[];
  clues: Clue[];
  solution: Record<string, Cell>;
  culprit: string;
  /** Feature introduced by this puzzle (clue type or character id), shown as a tip. */
  introduces?: string;
  rating?: PuzzleRating;
  seed?: number;
}

export interface PuzzleIndexEntry {
  id: string;
  file: string;
  title: LocalizedText;
  difficulty: Difficulty;
  size: number;
  timeOfDay: TimeOfDay;
  scale: Scale;
  locations: string[];
  /** True when a legendary character appears (spoiler-free flag for the UI is not shown). */
  legendary?: boolean;
}

export interface PuzzleIndex {
  version: 1;
  puzzles: PuzzleIndexEntry[];
}
