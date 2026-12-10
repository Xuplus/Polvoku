/**
 * Versioned, namespaced persistence on localStorage.
 * Every key lives under `polvoku:v<schema>:` so it never collides with other
 * games served from the same origin (e.g. elnuevos.es/*).
 */

export const APP_ID = 'polvoku';
export const SCHEMA_VERSION = 1;
export const prefixFor = (version: number) => `${APP_ID}:v${version}:`;
export const NS = prefixFor(SCHEMA_VERSION);
const META_KEY = `${NS}meta`;

/** Minimal Storage interface so tests can inject an in-memory backend. */
export interface KV {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
  key(index: number): string | null;
  readonly length: number;
}

export class MemoryKV implements KV {
  private map = new Map<string, string>();
  getItem(k: string) {
    return this.map.has(k) ? this.map.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, String(v));
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null;
  }
  get length() {
    return this.map.size;
  }
}

let backend: KV | null = null;
function kv(): KV {
  if (backend) return backend;
  try {
    if (typeof localStorage !== 'undefined') {
      const probe = `${NS}__probe`;
      localStorage.setItem(probe, '1');
      localStorage.removeItem(probe);
      backend = localStorage;
      return backend;
    }
  } catch {
    /* private mode / disabled storage: fall back to memory */
  }
  backend = new MemoryKV();
  return backend;
}

export function setBackend(b: KV) {
  backend = b;
}

export function read<T>(key: string, fallback: T): T {
  try {
    const raw = kv().getItem(NS + key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function write(key: string, value: unknown) {
  try {
    kv().setItem(NS + key, JSON.stringify(value));
  } catch {
    /* quota exceeded: ignore, progress is best-effort */
  }
}

export function remove(key: string) {
  kv().removeItem(NS + key);
}

/** All full keys under a prefix (default: every Polvoku key of any version). */
export function allKeys(prefix = `${APP_ID}:`): string[] {
  const out: string[] = [];
  const store = kv();
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (k && k.startsWith(prefix)) out.push(k);
  }
  return out;
}

/** Keys (without namespace) of the current version that start with `sub`. */
export function listKeys(sub = ''): string[] {
  return allKeys(NS + sub).map((k) => k.slice(NS.length));
}

// ------------------------------------------------------------------ migrations

/** Data of one schema version: key (without namespace) → parsed value. */
export type VersionData = Record<string, unknown>;

export interface Migration {
  from: number;
  to: number;
  run(data: VersionData): VersionData;
}

/**
 * Registry of migrations between schema versions. When the storage format changes,
 * bump SCHEMA_VERSION and add { from: 1, to: 2, run } here. Old keys are read from
 * `polvoku:v1:*`, transformed, and written to `polvoku:v2:*`.
 */
export const MIGRATIONS: Migration[] = [];

export function migrateData(data: VersionData, from: number, to = SCHEMA_VERSION, migrations = MIGRATIONS): VersionData {
  let v = from;
  let d = data;
  while (v < to) {
    const m = migrations.find((x) => x.from === v);
    if (!m) throw new Error(`No hay migración desde la versión ${v}`);
    d = m.run(d);
    v = m.to;
  }
  return d;
}

function readVersion(version: number): VersionData {
  const prefix = prefixFor(version);
  const out: VersionData = {};
  for (const k of allKeys(prefix)) {
    try {
      out[k.slice(prefix.length)] = JSON.parse(kv().getItem(k) ?? 'null');
    } catch {
      /* skip corrupt entries */
    }
  }
  return out;
}

/**
 * Runs on startup: finds data written by older schema versions, migrates it to the
 * current one and removes the old keys. Returns the version migrated from (or null).
 */
export function migrateStorage(migrations = MIGRATIONS, current = SCHEMA_VERSION): number | null {
  const meta = read<{ schema: number } | null>('meta', null);
  if (meta?.schema === current && current === SCHEMA_VERSION) return null;
  let migratedFrom: number | null = null;
  for (let v = 1; v < current; v++) {
    const old = readVersion(v);
    if (!Object.keys(old).length) continue;
    const data = migrateData(old, v, current, migrations);
    const prefix = prefixFor(current);
    for (const [k, val] of Object.entries(data)) kv().setItem(prefix + k, JSON.stringify(val));
    for (const k of allKeys(prefixFor(v))) kv().removeItem(k);
    migratedFrom = v;
  }
  kv().setItem(prefixFor(current) + 'meta', JSON.stringify({ schema: current }));
  return migratedFrom;
}

// ------------------------------------------------------------------ export / import

export interface ExportFile {
  app: typeof APP_ID;
  schema: number;
  exportedAt: string;
  data: VersionData;
}

export function exportProgress(): ExportFile {
  const data = readVersion(SCHEMA_VERSION);
  delete data.meta;
  return { app: APP_ID, schema: SCHEMA_VERSION, exportedAt: new Date().toISOString(), data };
}

/** Imports an export file (migrating it if it comes from an older version). Replaces current progress. */
export function importProgress(file: unknown, migrations = MIGRATIONS): { keys: number } {
  const f = file as Partial<ExportFile>;
  if (!f || f.app !== APP_ID || typeof f.schema !== 'number' || typeof f.data !== 'object' || f.data === null)
    throw new Error('Este fichero no es un progreso de Polvoku.');
  if (f.schema > SCHEMA_VERSION) throw new Error('Este progreso es de una versión más nueva del juego. Actualiza primero.');
  const data = migrateData(f.data as VersionData, f.schema, SCHEMA_VERSION, migrations);
  for (const k of allKeys(NS)) if (k !== META_KEY) kv().removeItem(k);
  let n = 0;
  for (const [k, v] of Object.entries(data)) {
    if (k === 'meta') continue;
    kv().setItem(NS + k, JSON.stringify(v));
    n++;
  }
  return { keys: n };
}

export function resetProgress() {
  for (const k of allKeys(NS)) if (k !== META_KEY) kv().removeItem(k);
}
