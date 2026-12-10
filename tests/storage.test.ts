import { beforeEach, describe, expect, it } from 'vitest';
import {
  MemoryKV,
  NS,
  exportProgress,
  importProgress,
  migrateData,
  migrateStorage,
  read,
  resetProgress,
  setBackend,
  write,
  type Migration,
} from '../src/storage/storage';
import { loadProgress, recordWin, unlockAchievements, loadAchievements } from '../src/storage/progress';

let mem: MemoryKV;
beforeEach(() => {
  mem = new MemoryKV();
  setBackend(mem);
});

describe('namespaced storage', () => {
  it('writes under polvoku:v1:* and leaves other games alone', () => {
    mem.setItem('otrojuego:save', '{"x":1}');
    write('settings', { lang: 'es' });
    expect(NS).toBe('polvoku:v1:');
    expect(mem.getItem('polvoku:v1:settings')).toBe('{"lang":"es"}');
    resetProgress();
    expect(mem.getItem('otrojuego:save')).toBe('{"x":1}');
    expect(read('settings', null)).toBeNull();
  });

  it('returns the fallback on corrupt JSON', () => {
    mem.setItem('polvoku:v1:progress', '{nope');
    expect(read('progress', 42)).toBe(42);
  });
});

describe('progress', () => {
  it('records wins and best times', () => {
    recordWin('p01', 90_000, 1, 0);
    const { newBest } = recordWin('p01', 60_000, 0, 0);
    const p = loadProgress();
    expect(newBest).toBe(true);
    expect(p.completed.p01.bestMs).toBe(60_000);
    expect(p.completed.p01.plays).toBe(2);
    expect(p.completed.p01.clean).toBe(true);
    expect(p.wins).toBe(2);
  });
  it('unlocks achievements once', () => {
    expect(unlockAchievements(['a', 'b'])).toEqual(['a', 'b']);
    expect(unlockAchievements(['a', 'c'])).toEqual(['c']);
    expect(Object.keys(loadAchievements()).sort()).toEqual(['a', 'b', 'c']);
  });
});

describe('export / import', () => {
  it('round-trips progress', () => {
    recordWin('p03', 1234, 0, 0);
    write('fichas', ['daero']);
    const file = exportProgress();
    expect(file.app).toBe('polvoku');
    resetProgress();
    expect(loadProgress().wins).toBe(0);
    importProgress(JSON.parse(JSON.stringify(file)));
    expect(loadProgress().completed.p03.bestMs).toBe(1234);
    expect(read('fichas', [])).toEqual(['daero']);
  });
  it('rejects foreign files', () => {
    expect(() => importProgress({ app: 'otro', schema: 1, data: {} })).toThrow();
    expect(() => importProgress({ app: 'polvoku', schema: 99, data: {} })).toThrow();
  });
});

describe('migrations', () => {
  const toV2: Migration = {
    from: 1,
    to: 2,
    run: (d) => ({ ...d, progress: { ...(d.progress as object), migrated: true } }),
  };
  it('chains migrations over plain data', () => {
    expect(migrateData({ progress: { wins: 1 } }, 1, 2, [toV2])).toEqual({ progress: { wins: 1, migrated: true } });
    expect(() => migrateData({}, 1, 3, [toV2])).toThrow();
  });
  it('moves v1 keys to v2 keys on startup', () => {
    mem.setItem('polvoku:v1:progress', JSON.stringify({ wins: 3 }));
    mem.setItem('otrojuego:v1:progress', '"intacto"');
    const from = migrateStorage([toV2], 2);
    expect(from).toBe(1);
    expect(JSON.parse(mem.getItem('polvoku:v2:progress')!)).toEqual({ wins: 3, migrated: true });
    expect(mem.getItem('polvoku:v1:progress')).toBeNull();
    expect(mem.getItem('otrojuego:v1:progress')).toBe('"intacto"');
  });
  it('is a no-op on fresh installs', () => {
    expect(migrateStorage()).toBeNull();
    expect(JSON.parse(mem.getItem('polvoku:v1:meta')!)).toEqual({ schema: 1 });
  });
});
