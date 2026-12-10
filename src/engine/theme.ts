import type {
  Character,
  Companion,
  LocationDef,
  LocationType,
  ObjectCategory,
  ObjectType,
  PersonalRule,
  ThemeData,
  Zone,
} from './types';

export const LOCATION_TYPES: LocationType[] = [
  'local',
  'gym',
  'restaurant',
  'nightclub',
  'plaza',
  'bar',
  'street',
  'park',
];

/** Indexed, read-only view over the theme config. */
export class Theme {
  readonly data: ThemeData;
  readonly characters = new Map<string, Character>();
  readonly castIds: string[];
  readonly victimIds: string[];
  readonly companions = new Map<string, Companion>();
  readonly locations = new Map<string, LocationDef>();
  readonly objects = new Map<string, ObjectType>();
  readonly categories = new Map<string, ObjectCategory>();

  constructor(data: ThemeData) {
    this.data = data;
    for (const c of data.cast) this.characters.set(c.id, c);
    for (const v of data.victims) this.characters.set(v.id, v);
    this.castIds = data.cast.map((c) => c.id);
    this.victimIds = data.victims.map((v) => v.id);
    for (const c of data.companions) this.companions.set(c.id, c);
    for (const l of data.locations) this.locations.set(l.id, l);
    for (const o of data.objects.objects) this.objects.set(o.id, o);
    for (const c of data.objects.categories) this.categories.set(c.id, c);
  }

  character(id: string): Character {
    const c = this.characters.get(id);
    if (!c) throw new Error(`Personaje desconocido: ${id}`);
    return c;
  }

  isVictim(id: string): boolean {
    return this.victimIds.includes(id);
  }

  isLegendary(id: string): boolean {
    return this.characters.get(id)?.rarity === 'legendary';
  }

  location(id: string): LocationDef {
    const l = this.locations.get(id);
    if (!l) throw new Error(`Lugar desconocido: ${id}`);
    return l;
  }

  zone(locationId: string, zoneId: string): Zone {
    const z = this.location(locationId).zones.find((z) => z.id === zoneId);
    if (!z) throw new Error(`Zona desconocida: ${locationId}/${zoneId}`);
    return z;
  }

  object(id: string): ObjectType {
    const o = this.objects.get(id);
    if (!o) throw new Error(`Objeto desconocido: ${id}`);
    return o;
  }

  companion(id: string): Companion {
    const c = this.companions.get(id);
    if (!c) throw new Error(`Compañero desconocido: ${id}`);
    return c;
  }

  /** Companions that must be on the grid whenever their owner appears. */
  companionsOf(personId: string): Companion[] {
    return this.data.companions.filter((c) => c.owner === personId);
  }

  rulesOf(personId: string): PersonalRule[] {
    return this.characters.get(personId)?.rules ?? [];
  }
}

const ID_RE = /^[a-z0-9_]+$/;

function checkRule(
  rule: PersonalRule,
  where: string,
  ids: { people: Set<string>; companions: Set<string>; locations: Set<string>; objects: Set<string>; categories: Set<string> },
  errors: string[],
) {
  const err = (m: string) => errors.push(`${where}: ${m}`);
  if (rule.when?.time && rule.when.time !== 'dia' && rule.when.time !== 'noche')
    err(`when.time debe ser "dia" o "noche"`);
  const thing = (r: { object?: string; category?: string; companion?: string }, allowEmpty = false) => {
    const set = [r.object, r.category, r.companion].filter((x) => x !== undefined);
    if (set.length > 1) err('indica solo uno de object/category/companion');
    if (set.length === 0 && !allowEmpty) err('falta object, category o companion');
    if (r.object && !ids.objects.has(r.object)) err(`objeto desconocido "${r.object}"`);
    if (r.category && !ids.categories.has(r.category)) err(`categoría desconocida "${r.category}"`);
    if (r.companion && !ids.companions.has(r.companion)) err(`compañero desconocido "${r.companion}"`);
  };
  switch (rule.type) {
    case 'alwaysInType':
      if (!LOCATION_TYPES.includes(rule.locationType)) err(`tipo de lugar desconocido "${rule.locationType}"`);
      break;
    case 'alwaysIn':
    case 'neverIn':
      if (!ids.locations.has(rule.location)) err(`lugar desconocido "${rule.location}"`);
      break;
    case 'sameRegionAs':
      if (!rule.companion && !rule.person) err('falta companion o person');
      if (rule.companion && !ids.companions.has(rule.companion)) err(`compañero desconocido "${rule.companion}"`);
      if (rule.person && !ids.people.has(rule.person)) err(`persona desconocida "${rule.person}"`);
      break;
    case 'regionContainsCategory':
      if (!ids.categories.has(rule.category)) err(`categoría desconocida "${rule.category}"`);
      break;
    case 'alwaysOn':
    case 'alwaysBeside':
      thing(rule);
      break;
    case 'neverBeside':
      thing(rule, !!rule.person);
      if (rule.person && !ids.people.has(rule.person)) err(`persona desconocida "${rule.person}"`);
      break;
    case 'neverSameRegionAs':
      if (!ids.people.has(rule.person)) err(`persona desconocida "${rule.person}"`);
      break;
    default:
      err(`tipo de regla desconocido "${(rule as { type: string }).type}"`);
  }
}

/** Validates theme config; returns human readable errors (Spanish). */
export function validateTheme(data: ThemeData): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  const people = new Set<string>([...data.cast, ...data.victims].map((c) => c.id));
  const ids = {
    people,
    companions: new Set(data.companions.map((c) => c.id)),
    locations: new Set(data.locations.map((l) => l.id)),
    objects: new Set(data.objects.objects.map((o) => o.id)),
    categories: new Set(data.objects.categories.map((c) => c.id)),
  };
  const checkChar = (c: Character, file: string) => {
    const where = `${file} → ${c.id ?? '?'}`;
    if (!c.id || !ID_RE.test(c.id)) errors.push(`${where}: id inválido (usa minúsculas, números o _)`);
    if (seen.has(c.id)) errors.push(`${where}: id repetido`);
    seen.add(c.id);
    if (!c.name) errors.push(`${where}: falta name`);
    if (!c.emoji) errors.push(`${where}: falta emoji`);
    if (c.rarity && c.rarity !== 'normal' && c.rarity !== 'legendary') errors.push(`${where}: rarity debe ser normal o legendary`);
    (c.rules ?? []).forEach((r, i) => checkRule(r, `${where} regla ${i + 1}`, ids, errors));
  };
  data.cast.forEach((c) => checkChar(c, 'cast.json'));
  data.victims.forEach((c) => checkChar(c, 'victims.json'));
  for (const v of data.victims)
    if ((v.rules ?? []).length) errors.push(`victims.json → ${v.id}: las víctimas no pueden tener reglas personales`);
  for (const c of data.companions) {
    if (!ID_RE.test(c.id)) errors.push(`companions.json → ${c.id}: id inválido`);
    if (c.owner && !people.has(c.owner)) errors.push(`companions.json → ${c.id}: dueño desconocido "${c.owner}"`);
  }
  for (const l of data.locations) {
    const where = `locations.json → ${l.id}`;
    if (!ID_RE.test(l.id)) errors.push(`${where}: id inválido`);
    if (!LOCATION_TYPES.includes(l.type)) errors.push(`${where}: tipo desconocido "${l.type}"`);
    if (!l.times?.length) errors.push(`${where}: falta times`);
    for (const t of l.times ?? []) if (t !== 'dia' && t !== 'noche') errors.push(`${where}: hora inválida "${t}"`);
    if (l.type === 'nightclub' && l.times.includes('dia')) errors.push(`${where}: una discoteca solo puede ser de noche`);
    for (const o of l.objects ?? []) if (!ids.objects.has(o)) errors.push(`${where}: objeto desconocido "${o}"`);
    const zoneIds = new Set<string>();
    for (const z of l.zones ?? []) {
      if (zoneIds.has(z.id)) errors.push(`${where}: zona repetida "${z.id}"`);
      zoneIds.add(z.id);
      for (const o of z.objects ?? []) if (!ids.objects.has(o)) errors.push(`${where}/${z.id}: objeto desconocido "${o}"`);
    }
  }
  for (const o of data.objects.objects) {
    for (const c of o.categories ?? []) if (!ids.categories.has(c)) errors.push(`objects.json → ${o.id}: categoría desconocida "${c}"`);
    if (typeof o.occupiable !== 'boolean') errors.push(`objects.json → ${o.id}: occupiable debe ser true/false`);
  }
  return errors;
}
