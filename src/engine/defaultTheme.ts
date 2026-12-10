import cast from '../../theme/cast.json';
import victims from '../../theme/victims.json';
import companions from '../../theme/companions.json';
import locations from '../../theme/locations.json';
import objects from '../../theme/objects.json';
import { Theme } from './theme';
import type { ThemeData } from './types';

/** Theme data bundled at build time from theme/*.json. */
export const themeData = { cast, victims, companions, locations, objects } as unknown as ThemeData;

let cached: Theme | null = null;
export function defaultTheme(): Theme {
  if (!cached) cached = new Theme(themeData);
  return cached;
}
