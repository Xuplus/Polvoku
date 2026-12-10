import { useMemo, useState } from 'preact/hooks';
import { regionPhrases, clueText, personName } from '../engine/text';
import type { Theme } from '../engine/theme';
import { CLUE_TYPES, type Clue, type ClueType, type Direction, type Puzzle, type ThingRef } from '../engine/types';
import { lt, t } from '../i18n';
import { Modal } from '../app/components/Modal';

const PERSON_TYPES: ClueType[] = ['inRegion', 'notInRegion', 'on', 'notOn', 'beside', 'notBeside', 'row', 'col', 'alone'];
const THING_TYPES: ClueType[] = ['on', 'notOn', 'beside', 'notBeside'];
const PAIR_TYPES: ClueType[] = ['sameRegion', 'notSameRegion', 'direction'];

const decodeThing = (s: string): ThingRef => {
  const [k, id] = [s.slice(0, 1), s.slice(2)];
  return k === 'o' ? { object: id } : k === 'c' ? { category: id } : { companion: id };
};

interface Props {
  theme: Theme;
  /** Normalized draft (regions with cells only). */
  puzzle: Puzzle;
  onAdd: (clue: Clue) => void;
  onClose: () => void;
}

export function ClueForm({ theme, puzzle, onAdd, onClose }: Props) {
  const people = [puzzle.victim, ...puzzle.friends];
  const things = useMemo(() => {
    const out: { key: string; label: string }[] = [];
    const types = [...new Set(puzzle.objects.map((o) => o.type))];
    for (const id of types) {
      const o = theme.objects.get(id);
      if (o) out.push({ key: `o:${id}`, label: t('editor.thing.object', { emoji: o.emoji, name: lt(o.name) }) });
    }
    const cats = new Set(types.flatMap((id) => theme.objects.get(id)?.categories ?? []));
    for (const id of cats) {
      const c = theme.categories.get(id);
      if (c) out.push({ key: `c:${id}`, label: t('editor.thing.category', { name: lt(c.name) }) });
    }
    for (const k of puzzle.companions) {
      const c = theme.companions.get(k.id);
      if (c) out.push({ key: `k:${k.id}`, label: `${c.emoji} ${c.name}` });
    }
    return out;
  }, [puzzle, theme]);

  const [type, setType] = useState<ClueType>('inRegion');
  const [person, setPerson] = useState(people[1] ?? people[0]);
  const [b, setB] = useState(people[0]);
  const [region, setRegion] = useState(puzzle.regions[0]?.id ?? '');
  const [thing, setThing] = useState(things[0]?.key ?? '');
  const [index, setIndex] = useState(0);
  const [dir, setDir] = useState<Direction>('N');
  const [distance, setDistance] = useState<number | ''>('');
  const [count, setCount] = useState(1);

  const clue: Clue | null = (() => {
    switch (type) {
      case 'inRegion':
      case 'notInRegion':
        return region ? { type, person, region } : null;
      case 'on':
      case 'notOn':
      case 'beside':
      case 'notBeside':
        return thing ? { type, person, ...decodeThing(thing) } : null;
      case 'row':
      case 'col':
        return { type, person, index };
      case 'sameRegion':
      case 'notSameRegion':
        return person !== b ? { type, a: person, b } : null;
      case 'direction':
        return person !== b ? { type, a: person, b, dir, ...(distance === '' ? {} : { distance }) } : null;
      case 'alone':
        return { type, person };
      case 'regionCount':
        return region ? { type, region, count } : null;
    }
  })();

  const preview = clue ? clueText(theme, { ...puzzle, clues: [...puzzle.clues, clue] }, clue, puzzle.clues.length) : '';
  const personSelect = (value: string, set: (v: string) => void) => (
    <select value={value} onChange={(e) => set((e.target as HTMLSelectElement).value)}>
      {people.map((id) => (
        <option key={id} value={id}>
          {theme.characters.get(id)?.emoji} {personName(theme, id)}
        </option>
      ))}
    </select>
  );

  return (
    <Modal onClose={onClose} label={t('editor.addClue')}>
      <h3>{t('editor.addClue')}</h3>
      <label class="efield">
        <span>{t('editor.clueForm.type')}</span>
        <select value={type} onChange={(e) => setType((e.target as HTMLSelectElement).value as ClueType)}>
          {CLUE_TYPES.map((ct) => (
            <option key={ct} value={ct}>
              {t(`clueName.${ct}`)}
            </option>
          ))}
        </select>
      </label>
      {(PERSON_TYPES.includes(type) || PAIR_TYPES.includes(type)) && (
        <label class="efield">
          <span>{t('editor.clueForm.person')}</span>
          {personSelect(person, setPerson)}
        </label>
      )}
      {(type === 'inRegion' || type === 'notInRegion' || type === 'regionCount') && (
        <label class="efield">
          <span>{t('editor.clueForm.region')}</span>
          <select value={region} onChange={(e) => setRegion((e.target as HTMLSelectElement).value)}>
            {puzzle.regions.map((r) => (
              <option key={r.id} value={r.id}>
                {regionPhrases(theme, r).name}
              </option>
            ))}
          </select>
        </label>
      )}
      {THING_TYPES.includes(type) &&
        (things.length ? (
          <label class="efield">
            <span>{t('editor.clueForm.thing')}</span>
            <select value={thing} onChange={(e) => setThing((e.target as HTMLSelectElement).value)}>
              {things.map((x) => (
                <option key={x.key} value={x.key}>
                  {x.label}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p class="muted small">{t('editor.clueForm.noThings')}</p>
        ))}
      {(type === 'row' || type === 'col') && (
        <label class="efield">
          <span>{t(type === 'row' ? 'editor.clueForm.row' : 'editor.clueForm.col')}</span>
          <select value={index} onChange={(e) => setIndex(Number((e.target as HTMLSelectElement).value))}>
            {Array.from({ length: puzzle.size }, (_, i) => (
              <option key={i} value={i}>
                {type === 'row' ? i + 1 : String.fromCharCode(65 + i)}
              </option>
            ))}
          </select>
        </label>
      )}
      {type === 'direction' && (
        <>
          <label class="efield">
            <span>{t('editor.clueForm.dir')}</span>
            <select value={dir} onChange={(e) => setDir((e.target as HTMLSelectElement).value as Direction)}>
              {(['N', 'S', 'E', 'W'] as Direction[]).map((d) => (
                <option key={d} value={d}>
                  {t(`editor.dir.${d}`)}
                </option>
              ))}
            </select>
          </label>
          <label class="efield">
            <span>{t('editor.clueForm.distance')}</span>
            <select
              value={distance}
              onChange={(e) => {
                const v = (e.target as HTMLSelectElement).value;
                setDistance(v === '' ? '' : Number(v));
              }}
            >
              <option value="">{t('editor.clueForm.anyDistance')}</option>
              {Array.from({ length: puzzle.size - 1 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      {PAIR_TYPES.includes(type) && (
        <label class="efield">
          <span>{t('editor.clueForm.b')}</span>
          {personSelect(b, setB)}
        </label>
      )}
      {type === 'regionCount' && (
        <label class="efield">
          <span>{t('editor.clueForm.count')}</span>
          <select value={count} onChange={(e) => setCount(Number((e.target as HTMLSelectElement).value))}>
            {Array.from({ length: people.length + 1 }, (_, i) => (
              <option key={i} value={i}>
                {i}
              </option>
            ))}
          </select>
        </label>
      )}
      {clue && (
        <div class="tip">
          <div class="small muted">{t('editor.clueForm.preview')}</div>
          {preview}
        </div>
      )}
      <div class="row-btns">
        <button class="btn" onClick={onClose}>
          {t('common.cancel')}
        </button>
        <button class="btn btn-primary" disabled={!clue} onClick={() => clue && onAdd(clue)}>
          {t('editor.clueForm.add')}
        </button>
      </div>
    </Modal>
  );
}
