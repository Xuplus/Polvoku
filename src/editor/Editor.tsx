import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { defaultTheme } from '../engine/defaultTheme';
import type { Theme } from '../engine/theme';
import { buildModel, colOf, rowOf, type Model } from '../engine/model';
import { encodePuzzle } from '../engine/share';
import { clueFormal, clueText, personName, regionPhrases, ruleFormal } from '../engine/text';
import type { Cell, Clue, LocalizedText, Puzzle, Scale, TimeOfDay } from '../engine/types';
import { lt, t } from '../i18n';
import { emptyBoard } from '../storage/progress';
import { DAY_PALETTE, Grid, NIGHT_PALETTE, regionColors } from '../app/components/Grid';
import { Modal } from '../app/components/Modal';
import { useApp } from '../app/context';
import { Icon } from '../app/ui/icons';
import { loadPuzzle, puzzleIndex } from '../app/data';
import { isAndroidApp, saveTextFile } from '../app/platform';
import { back, navigate } from '../app/router';
import { SOLUTION_CAP, type Analysis } from './analysis';
import { ClueForm } from './ClueForm';
import {
  currentDraft,
  deleteDraft,
  finalize,
  listDrafts,
  loadDraft,
  newDraft,
  normalize,
  paint,
  parseDraft,
  resize,
  saveDraft,
  setPeople,
  setPlaces,
} from './draft';
import { useAnalysis } from './useAnalysis';

type Tab = 'case' | 'regions' | 'things' | 'people' | 'clues';
const TABS: Tab[] = ['case', 'regions', 'things', 'people', 'clues'];

type Tool = { kind: 'object'; type: string } | { kind: 'companion'; id: string } | { kind: 'select' } | { kind: 'erase' };

const TINT_AMBIGUOUS = 'rgba(255, 170, 0, 0.38)';
const TINT_CANDIDATE = 'rgba(90, 200, 255, 0.38)';
const TINT_SELECTED = 'rgba(255, 79, 139, 0.35)';

function download(name: string, data: unknown) {
  return saveTextFile(name, JSON.stringify(data, null, 2) + '\n');
}

/** Edits the Spanish text of a localized field (the editor writes Spanish). */
const withEs = (v: LocalizedText, es: string): LocalizedText => (typeof v === 'string' ? { es } : { ...v, es });

/** Bounding box of an object's cells. */
function box(cells: Cell[]) {
  const rows = cells.map((c) => c[0]), cols = cells.map((c) => c[1]);
  const r0 = Math.min(...rows), c0 = Math.min(...cols);
  return { r0, c0, h: Math.max(...rows) - r0 + 1, w: Math.max(...cols) - c0 + 1 };
}
function rect(r0: number, c0: number, h: number, w: number): Cell[] {
  const out: Cell[] = [];
  for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) out.push([r, c]);
  return out;
}

export function Editor() {
  const theme = useMemo(() => defaultTheme(), []);
  const { toast, confirm } = useApp();
  const [draft, setDraftState] = useState<Puzzle>(() => currentDraft() ?? newDraft(theme));
  const past = useRef<Puzzle[]>([]);
  const future = useRef<Puzzle[]>([]);
  const lastKey = useRef<string | null>(null);
  const [, forceRender] = useState(0);

  /** Applies a change with undo history; consecutive changes with the same key (a paint stroke) merge. */
  const commit = (next: Puzzle, key?: string) => {
    if (next === draft) return;
    if (!key || key !== lastKey.current) {
      past.current.push(draft);
      if (past.current.length > 150) past.current.shift();
    }
    lastKey.current = key ?? null;
    future.current = [];
    setDraftState(next);
  };
  const undo = () => {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(draft);
    lastKey.current = null;
    setDraftState(prev);
  };
  const redo = () => {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(draft);
    lastKey.current = null;
    setDraftState(next);
  };
  const replaceDraft = (p: Puzzle) => {
    past.current = [];
    future.current = [];
    lastKey.current = null;
    setDraftState(p);
    forceRender((x) => x + 1);
  };

  // autosave
  useEffect(() => {
    const id = window.setTimeout(() => saveDraft(draft), 400);
    return () => window.clearTimeout(id);
  }, [draft]);

  const { analysis, busy, autoClues } = useAnalysis(draft);
  const [tab, setTab] = useState<Tab>('case');
  const [brush, setBrush] = useState<string>(draft.regions[0]?.id ?? 'a');
  const [tool, setTool] = useState<Tool>({ kind: 'select' });
  const [selObj, setSelObj] = useState<number | null>(null);
  const [selPerson, setSelPerson] = useState<string | null>(null);
  const [showAmbiguous, setShowAmbiguous] = useState(false);
  const [menu, setMenu] = useState(false);
  const [clueForm, setClueForm] = useState(false);
  const [autoBusy, setAutoBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const model = useMemo<Model | string>(() => {
    try {
      return buildModel(draft, theme);
    } catch (e) {
      return (e as Error).message;
    }
  }, [draft, theme]);
  const norm = useMemo(() => normalize(draft), [draft]);
  const N = draft.size;
  const cellOf = (cell: number): Cell => [rowOf(N, cell), colOf(N, cell)];

  const board = useMemo(() => {
    const placements: Record<string, number> = {};
    for (const [id, [r, c]] of Object.entries(draft.solution)) placements[id] = r * N + c;
    return { ...emptyBoard(), placements };
  }, [draft.solution, N]);

  const tint = useMemo(() => {
    const m = new Map<number, string>();
    if (showAmbiguous && analysis) for (const c of analysis.ambiguous) m.set(c, TINT_AMBIGUOUS);
    if (tab === 'people' && selPerson && analysis?.candidates[selPerson])
      for (const c of analysis.candidates[selPerson]) m.set(c, TINT_CANDIDATE);
    if (tab === 'things' && selObj !== null && draft.objects[selObj])
      for (const [r, c] of draft.objects[selObj].cells) m.set(r * N + c, TINT_SELECTED);
    return m;
  }, [showAmbiguous, analysis, tab, selPerson, selObj, draft.objects, N]);

  // --- grid interactions per tab ---
  const onPaint = (cell: number) => {
    if (!draft.regions.some((r) => r.id === brush)) return;
    setDraftState((cur) => {
      const next = paint(cur, cellOf(cell), brush);
      if (next !== cur && lastKey.current !== 'paint') {
        past.current.push(cur);
        future.current = [];
        lastKey.current = 'paint';
      }
      return next;
    });
  };
  const endStroke = () => {
    if (lastKey.current === 'paint') lastKey.current = null;
  };

  const objectAtCell = (r: number, c: number) => draft.objects.findIndex((o) => o.cells.some(([rr, cc]) => rr === r && cc === c));

  const onThingTap = (cell: number) => {
    const [r, c] = cellOf(cell);
    const oi = objectAtCell(r, c);
    const ki = draft.companions.findIndex((k) => k.cell[0] === r && k.cell[1] === c);
    if (tool.kind === 'erase') {
      if (ki >= 0) commit({ ...draft, companions: draft.companions.filter((_, i) => i !== ki) });
      else if (oi >= 0) {
        commit({ ...draft, objects: draft.objects.filter((_, i) => i !== oi) });
        setSelObj(null);
      }
      return;
    }
    if (tool.kind === 'companion') {
      const others = draft.companions.filter((k) => k.id !== tool.id);
      commit({ ...draft, companions: [...others, { id: tool.id, cell: [r, c] }] });
      return;
    }
    if (oi >= 0) {
      setSelObj(oi);
      return;
    }
    if (tool.kind === 'object') {
      commit({ ...draft, objects: [...draft.objects, { type: tool.type, cells: [[r, c]] }] });
      setSelObj(draft.objects.length);
    } else setSelObj(null);
  };

  const changeObject = (dr: number, dc: number, dh: number, dw: number) => {
    if (selObj === null) return;
    const o = draft.objects[selObj];
    const b = box(o.cells);
    const h = b.h + dh, w = b.w + dw, r0 = b.r0 + dr, c0 = b.c0 + dc;
    if (h < 1 || w < 1 || r0 < 0 || c0 < 0 || r0 + h > N || c0 + w > N) return;
    const objects = draft.objects.map((x, i) => (i === selObj ? { ...x, cells: rect(r0, c0, h, w) } : x));
    commit({ ...draft, objects });
  };

  const onPlaceTap = (cell: number) => {
    if (!selPerson) return;
    const [r, c] = cellOf(cell);
    const solution = { ...draft.solution };
    const current = solution[selPerson];
    if (current && current[0] === r && current[1] === c) delete solution[selPerson];
    else {
      for (const [id, [rr, cc]] of Object.entries(solution)) if (rr === r && cc === c) delete solution[id];
      solution[selPerson] = [r, c];
    }
    commit({ ...draft, solution });
  };

  const onTap = tab === 'things' ? onThingTap : tab === 'people' ? onPlaceTap : undefined;

  // --- actions ---
  const final = analysis && !busy ? finalize(draft, analysis) : null;
  const playtest = () => {
    if (!final) return toast(t('editor.needUnique'));
    saveDraft(draft);
    navigate(`/p/${encodePuzzle(final)}`);
  };
  const share = async () => {
    if (!final) return toast(t('editor.needUnique'));
    const url = `${location.href.split('#')[0]}#/p/${encodePuzzle(final)}`;
    try {
      await navigator.clipboard.writeText(url);
      toast(t('editor.linkCopied'));
    } catch {
      prompt(t('editor.share'), url);
    }
  };
  const doExport = () => download(`${draft.id}.json`, final ?? norm);
  const doImport = async (e: Event) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const p = parseDraft(JSON.parse(await file.text()));
      replaceDraft(p);
      setMenu(false);
      toast(t('editor.loaded', { title: lt(p.title) }));
    } catch (err) {
      toast((err as Error).message);
    }
    (e.target as HTMLInputElement).value = '';
  };
  const openPublished = async (id: string) => {
    const p = await loadPuzzle(id);
    if (!p) return;
    replaceDraft(parseDraft(JSON.parse(JSON.stringify(p))));
    setMenu(false);
    toast(t('editor.loaded', { title: lt(p.title) }));
  };
  const startNew = async () => {
    setMenu(false);
    if (!(await confirm({ title: t('editor.new'), message: t('editor.confirmNew'), confirm: t('editor.new'), cancel: t('common.cancel') }))) return;
    saveDraft(draft);
    replaceDraft(newDraft(theme));
    setMenu(false);
  };
  const runAutoClues = async () => {
    setAutoBusy(true);
    const clues = await autoClues(Date.now() & 0xffff);
    setAutoBusy(false);
    if (!clues) return toast(t('editor.autoCluesFail'));
    commit({ ...draft, clues });
    toast(t('editor.autoCluesDone', { n: clues.length }));
  };

  const night = draft.timeOfDay === 'noche';
  const palette = night ? NIGHT_PALETTE : DAY_PALETTE;
  const colors = typeof model === 'string' ? [] : regionColors(model);

  return (
    <div class={`screen editor ${night ? '' : 'is-day'}`}>
      <header class="navbar navbar-scrolled play-nav">
        <div class="navbar-side">
          <button class="nav-back" onClick={() => back('ajustes')} aria-label={t('nav.back')}>
            <Icon name="back" size={26} stroke={2.4} />
          </button>
        </div>
        <div class="navbar-title play-title">
          <div class="play-title-main">{t('editor.title')}</div>
          <div class="play-title-sub">{lt(draft.title)}</div>
        </div>
        <div class="navbar-side navbar-actions">
          <button class="nav-btn" onClick={undo} disabled={!past.current.length} aria-label={t('play.undo')}>
            <Icon name="undo" />
          </button>
          <button class="nav-btn" onClick={redo} disabled={!future.current.length} aria-label={t('play.redo')}>
            <Icon name="redo" />
          </button>
          <button class="nav-btn" onClick={playtest} aria-label={t('editor.playtest')} title={t('editor.playtest')}>
            <Icon name="play" filled />
          </button>
          <button class="nav-btn" onClick={() => setMenu(true)} aria-label={t('editor.menu')}>
            <Icon name="more" />
          </button>
        </div>
      </header>

      <div class="scroll">
      <div class="play-layout">
        <div class="play-board" onPointerUp={endStroke} onPointerCancel={endStroke}>
          {typeof model === 'string' ? (
            <div class="banner banner-warn">{model}</div>
          ) : (
            <Grid
              model={model}
              board={board}
              editor
              cellTint={tint}
              onTap={onTap}
              onPaint={tab === 'regions' ? onPaint : undefined}
            />
          )}

        </div>

        <div class="editor-panel">
          <StatusPanel
            theme={theme}
            analysis={analysis}
            busy={busy}
            draft={draft}
            showAmbiguous={showAmbiguous}
            setShowAmbiguous={setShowAmbiguous}
          />
          <div class="tabs" role="tablist">
            {TABS.map((k) => (
              <button key={k} role="tab" aria-selected={tab === k} class={`tab ${tab === k ? 'tab-on' : ''}`} onClick={() => setTab(k)}>
                {t(`editor.tab.${k}`)}
              </button>
            ))}
          </div>

          {/* called as functions (not <Components/>) so inputs keep focus across renders */}
          {tab === 'case' && CaseTab({ draft, commit })}

          {tab === 'regions' && (
            <div class="pad-s">
              <p class="muted small">{t('editor.regions.help')}</p>
              <div class="chips">
                {draft.regions.map((r, i) => {
                  const count = draft.regionGrid.join('').split(r.id).length - 1;
                  return (
                    <button key={r.id} class={`chip ${brush === r.id ? 'chip-on' : ''}`} onClick={() => setBrush(r.id)}>
                      <span class="swatch" style={{ background: palette[(colors[i] ?? i) % palette.length] }} />
                      {regionPhrases(theme, r).name}
                      <span class="muted small">{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'things' &&
            ThingsTab({
              draft,
              tool,
              setTool: (x) => {
                setTool(x);
                if (x.kind !== 'select') setSelObj(null);
              },
              selObj,
              changeObject,
              removeSelected: () => {
                if (selObj === null) return;
                commit({ ...draft, objects: draft.objects.filter((_, i) => i !== selObj) });
                setSelObj(null);
              },
            })}

          {tab === 'people' && PeopleTab({ draft, commit, analysis, selPerson, setSelPerson })}

          {tab === 'clues' && (
            <div class="pad-s">
              {!draft.clues.length && <p class="muted">{t('editor.clues.empty')}</p>}
              <ol class="clues edit-clues">
                {draft.clues.map((c, i) => {
                  const bad = analysis?.intended?.falseClues.includes(i);
                  return (
                    <li key={i} class={bad ? 'clue-bad' : ''}>
                      <div class="clue-text">{clueText(theme, norm, c, i)}</div>
                      <div class="clue-formal">{clueFormal(theme, norm, c)}</div>
                      {bad && <div class="small warn-text">⚠️ {t('editor.falseClue')}</div>}
                      <button class="icon-btn clue-del" onClick={() => commit({ ...draft, clues: draft.clues.filter((_, j) => j !== i) })} aria-label={t('editor.delete')}>✕</button>
                    </li>
                  );
                })}
              </ol>
              <div class="row-btns">
                <button class="btn" onClick={() => setClueForm(true)}>＋ {t('editor.addClue')}</button>
                <button class="btn btn-primary" disabled={autoBusy || !analysis?.intended?.valid} onClick={runAutoClues}>
                  {autoBusy ? t('editor.working') : `✨ ${t('editor.autoClues')}`}
                </button>
              </div>
              {!analysis?.intended?.valid && <p class="muted small">{t('editor.autoCluesHelp')}</p>}
              {!!analysis?.suggestions.length && (
                <>
                  <h3>{t('editor.suggestions')}</h3>
                  <p class="muted small">
                    {analysis.suggestionsFromIntended ? t('editor.suggestionsHelp') : t('editor.suggestionsFromExample')}
                  </p>
                  <ul class="suggestions">
                    {analysis.suggestions.map((s, i) => (
                      <li key={i}>
                        <div>
                          <div class="clue-text">{clueText(theme, norm, s.clue, draft.clues.length + i)}</div>
                          <div class="clue-formal">
                            {clueFormal(theme, norm, s.clue)} · {t('editor.eliminates', { n: s.eliminates, total: analysis.rivals })}
                          </div>
                        </div>
                        <button class="btn" onClick={() => commit({ ...draft, clues: [...draft.clues, s.clue] })} aria-label={t('editor.addClue')}>＋</button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
        </div>
      </div>
      </div>

      {clueForm && (
        <ClueForm
          theme={theme}
          puzzle={norm}
          onClose={() => setClueForm(false)}
          onAdd={(c: Clue) => {
            commit({ ...draft, clues: [...draft.clues, c] });
            setClueForm(false);
          }}
        />
      )}

      {menu && (
        <Modal onClose={() => setMenu(false)} label={t('editor.menu')}>
          <div class="col-btns">
            <button class="btn btn-primary" onClick={playtest}>▶️ {t('editor.playtest')}</button>
            {/* in the Android app a link would point at the app's internal address: useless to others */}
            {!isAndroidApp() && <button class="btn" onClick={share}>🔗 {t('editor.share')}</button>}
            <button class="btn" onClick={doExport}>💾 {t('editor.export')}</button>
            <button class="btn" onClick={() => fileRef.current?.click()}>📂 {t('editor.import')}</button>
            <button class="btn" onClick={startNew}>🆕 {t('editor.new')}</button>
          </div>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={doImport} />
          <h3>{t('editor.drafts')}</h3>
          <DraftList current={draft.id} onOpen={(id) => { const p = loadDraft(id); if (p) { replaceDraft(p); setMenu(false); } }} />
          {!!puzzleIndex.puzzles.length && (
            <>
              <h3>{t('editor.openPublished')}</h3>
              <select class="wide" onChange={(e) => { const v = (e.target as HTMLSelectElement).value; if (v) openPublished(v); }}>
                <option value="">—</option>
                {puzzleIndex.puzzles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id} · {lt(p.title)}
                  </option>
                ))}
              </select>
            </>
          )}
        </Modal>
      )}
    </div>
  );

  // --- sub-components that close over theme ---

  function CaseTab({ draft, commit }: { draft: Puzzle; commit: (p: Puzzle, key?: string) => void }) {
    const setTime = (time: TimeOfDay) => commit(setPlaces(theme, draft, draft.scale, draft.locations, time));
    const setScale = (scale: Scale) => {
      if (scale === draft.scale) return;
      const locs = scale === 'venue' ? [draft.locations[0] ?? 'elnuevos'] : draft.locations.slice(0, 1);
      const next = setPlaces(theme, draft, scale, locs);
      setBrush(next.regions[0]?.id ?? 'a');
      commit(next);
    };
    const toggleLoc = (id: string) => {
      let locs: string[];
      if (draft.scale === 'venue') locs = [id];
      else locs = draft.locations.includes(id) ? draft.locations.filter((l) => l !== id) : [...draft.locations, id];
      if (!locs.length) return;
      const next = setPlaces(theme, draft, draft.scale, locs);
      if (!next.regions.some((r) => r.id === brush)) setBrush(next.regions[0]?.id ?? 'a');
      commit(next);
    };
    return (
      <div class="pad-s">
        <label class="efield">
          <span>{t('editor.field.title')}</span>
          <input value={lt(draft.title)} onInput={(e) => commit({ ...draft, title: withEs(draft.title, (e.target as HTMLInputElement).value) }, 'title')} />
        </label>
        <label class="efield efield-col">
          <span>{t('editor.field.intro')}</span>
          <textarea rows={4} value={lt(draft.intro)} onInput={(e) => commit({ ...draft, intro: withEs(draft.intro, (e.target as HTMLTextAreaElement).value) }, 'intro')} />
          <span class="muted small">{t('editor.field.introHelp')}</span>
        </label>
        <label class="efield">
          <span>{t('editor.field.occasion')}</span>
          <input value={draft.occasion ?? ''} onInput={(e) => commit({ ...draft, occasion: (e.target as HTMLInputElement).value || undefined }, 'occasion')} />
        </label>
        <div class="efield">
          <span>{t('editor.field.time')}</span>
          <div class="seg">
            {(['dia', 'noche'] as TimeOfDay[]).map((x) => (
              <button key={x} class={draft.timeOfDay === x ? 'seg-on' : ''} onClick={() => setTime(x)}>
                {x === 'dia' ? '☀️' : '🌙'} {t(`time.${x}`)}
              </button>
            ))}
          </div>
        </div>
        <div class="efield">
          <span>{t('editor.field.size')}</span>
          <div class="seg">
            {[4, 5, 6, 7, 8, 9].map((n) => (
              <button key={n} class={draft.size === n ? 'seg-on' : ''} onClick={() => n !== draft.size && commit(resize(draft, n))}>
                {n}
              </button>
            ))}
          </div>
        </div>
        <div class="efield">
          <span>{t('editor.field.scale')}</span>
          <div class="seg">
            {(['venue', 'town'] as Scale[]).map((x) => (
              <button key={x} class={draft.scale === x ? 'seg-on' : ''} onClick={() => setScale(x)}>
                {t(`editor.scale.${x}`)}
              </button>
            ))}
          </div>
        </div>
        <div class="efield efield-col">
          <span>{t(draft.scale === 'venue' ? 'editor.field.location' : 'editor.field.locations')}</span>
          <div class="chips">
            {theme.data.locations.map((l) => {
              const open = l.times.includes(draft.timeOfDay);
              const on = draft.locations.includes(l.id);
              return (
                <button key={l.id} class={`chip ${on ? 'chip-on' : ''} ${open ? '' : 'chip-off'}`} onClick={() => toggleLoc(l.id)} title={open ? '' : t('editor.closed')}>
                  {l.emoji} {l.name}
                  {l.type === 'nightclub' && <span class="muted small"> · {t('editor.club')}</span>}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  function ThingsTab(props: {
    draft: Puzzle;
    tool: Tool;
    setTool: (t: Tool) => void;
    selObj: number | null;
    changeObject: (dr: number, dc: number, dh: number, dw: number) => void;
    removeSelected: () => void;
  }) {
    const { draft, tool, setTool, selObj, changeObject, removeSelected } = props;
    const suggested = new Set<string>();
    for (const r of draft.regions) {
      const loc = theme.locations.get(r.location);
      const list = r.zone ? loc?.zones.find((z) => z.id === r.zone)?.objects : loc?.objects;
      for (const o of list ?? []) suggested.add(o);
    }
    const all = theme.data.objects.objects;
    const chip = (id: string) => {
      const o = theme.objects.get(id)!;
      const on = tool.kind === 'object' && tool.type === id;
      return (
        <button key={id} class={`chip ${on ? 'chip-on' : ''}`} onClick={() => setTool({ kind: 'object', type: id })} title={t(o.occupiable ? 'editor.occupiable' : 'editor.blocking')}>
          {o.emoji} {lt(o.name)}
          {!o.occupiable && <span class="muted small"> ⛔</span>}
        </button>
      );
    };
    const sel = selObj !== null ? draft.objects[selObj] : null;
    const selType = sel ? theme.objects.get(sel.type) : null;
    return (
      <div class="pad-s">
        <p class="muted small">{t('editor.things.help')}</p>
        <div class="seg">
          <button class={tool.kind === 'select' ? 'seg-on' : ''} onClick={() => setTool({ kind: 'select' })}>👆 {t('editor.tool.select')}</button>
          <button class={tool.kind === 'erase' ? 'seg-on' : ''} onClick={() => setTool({ kind: 'erase' })}>🧽 {t('editor.tool.erase')}</button>
        </div>
        {sel && selType && (
          <div class="obj-tools">
            <div>{t('editor.selected', { name: `${selType.emoji} ${lt(selType.name)}` })}</div>
            <div class="row-btns">
              <button class="btn" onClick={() => changeObject(0, -1, 0, 0)}>←</button>
              <button class="btn" onClick={() => changeObject(-1, 0, 0, 0)}>↑</button>
              <button class="btn" onClick={() => changeObject(1, 0, 0, 0)}>↓</button>
              <button class="btn" onClick={() => changeObject(0, 1, 0, 0)}>→</button>
            </div>
            <div class="row-btns">
              <button class="btn" onClick={() => changeObject(0, 0, 0, 1)}>{t('editor.wider')}</button>
              <button class="btn" onClick={() => changeObject(0, 0, 0, -1)}>{t('editor.narrower')}</button>
              <button class="btn" onClick={() => changeObject(0, 0, 1, 0)}>{t('editor.taller')}</button>
              <button class="btn" onClick={() => changeObject(0, 0, -1, 0)}>{t('editor.shorter')}</button>
              <button class="btn btn-danger" onClick={removeSelected}>{t('editor.delete')}</button>
            </div>
          </div>
        )}
        <h4>{t('editor.companions')}</h4>
        <div class="chips">
          {theme.data.companions.map((k) => (
            <button key={k.id} class={`chip ${tool.kind === 'companion' && tool.id === k.id ? 'chip-on' : ''}`} onClick={() => setTool({ kind: 'companion', id: k.id })}>
              {k.emoji} {k.name}
            </button>
          ))}
        </div>
        <h4>{t('editor.suggested')}</h4>
        <div class="chips">{[...suggested].filter((id) => theme.objects.has(id)).map(chip)}</div>
        <details>
          <summary>{t('editor.allObjects')}</summary>
          <div class="chips">{all.filter((o) => !suggested.has(o.id)).map((o) => chip(o.id))}</div>
        </details>
      </div>
    );
  }

  function PeopleTab(props: {
    draft: Puzzle;
    commit: (p: Puzzle) => void;
    analysis: Analysis | null;
    selPerson: string | null;
    setSelPerson: (id: string | null) => void;
  }) {
    const { draft, commit, analysis, selPerson, setSelPerson } = props;
    const need = draft.size - 1;
    const toggleFriend = (id: string) => {
      const friends = draft.friends.includes(id) ? draft.friends.filter((f) => f !== id) : [...draft.friends, id];
      let next = setPeople(draft, draft.victim, friends);
      // companions follow their owners
      for (const comp of theme.companionsOf(id)) {
        if (friends.includes(id) && !next.companions.some((k) => k.id === comp.id)) {
          const free = findFreeCell(next);
          if (free) next = { ...next, companions: [...next.companions, { id: comp.id, cell: free }] };
        }
        if (!friends.includes(id)) next = { ...next, companions: next.companions.filter((k) => k.id !== comp.id) };
      }
      commit(next);
    };
    const people = [draft.victim, ...draft.friends];
    const withRules = draft.friends.filter((f) => (theme.characters.get(f)?.rules ?? []).length);
    return (
      <div class="pad-s">
        <h4>{t('editor.victim')}</h4>
        <div class="chips">
          {theme.data.victims.map((v) => (
            <button key={v.id} class={`chip chip-victim ${draft.victim === v.id ? 'chip-on' : ''}`} onClick={() => commit(setPeople(draft, v.id, draft.friends))}>
              {v.emoji} {v.name}
            </button>
          ))}
        </div>
        <h4>{t('editor.friends', { n: draft.friends.length, total: need })}</h4>
        <div class="chips">
          {theme.data.cast.map((c) => (
            <button key={c.id} class={`chip ${draft.friends.includes(c.id) ? 'chip-on' : ''} ${c.rarity === 'legendary' ? 'chip-shiny' : ''}`} onClick={() => toggleFriend(c.id)}>
              {c.emoji} {c.name}
            </button>
          ))}
        </div>
        {!!withRules.length && (
          <>
            <h4>{t('editor.rules')}</h4>
            <ul class="rule-list small">
              {withRules.flatMap((f) =>
                (theme.characters.get(f)?.rules ?? []).map((rule, i) => (
                  <li key={`${f}${i}`}>
                    <b>{personName(theme, f)}</b>: {ruleFormal(theme, rule)}
                  </li>
                )),
              )}
            </ul>
          </>
        )}
        <h4>{t('editor.place.title')}</h4>
        <p class="muted small">{t('editor.place.help')}</p>
        <div class="chips">
          {people.map((id) => {
            const placed = !!draft.solution[id];
            return (
              <button key={id} class={`chip ${selPerson === id ? 'chip-on' : ''} ${placed ? 'chip-placed' : ''} ${id === draft.victim ? 'chip-victim' : ''}`} onClick={() => setSelPerson(selPerson === id ? null : id)}>
                {theme.characters.get(id)?.emoji} {personName(theme, id)}
                {placed && ' ✓'}
              </button>
            );
          })}
        </div>
        <div class="row-btns">
          <button class="btn" disabled={!analysis?.example} onClick={() => analysis?.example && commit({ ...draft, solution: analysis.example })}>
            🎲 {t('editor.useExample')}
          </button>
          <button class="btn" disabled={!Object.keys(draft.solution).length} onClick={() => commit({ ...draft, solution: {} })}>
            {t('editor.clearPlacement')}
          </button>
        </div>
      </div>
    );
  }
}

function findFreeCell(p: Puzzle): Cell | null {
  const taken = new Set<string>();
  for (const o of p.objects) for (const [r, c] of o.cells) taken.add(`${r},${c}`);
  for (const k of p.companions) taken.add(`${k.cell[0]},${k.cell[1]}`);
  for (let r = p.size - 1; r >= 0; r--) for (let c = p.size - 1; c >= 0; c--) if (!taken.has(`${r},${c}`)) return [r, c];
  return null;
}

function DraftList({ current, onOpen }: { current: string; onOpen: (id: string) => void }) {
  const { confirm } = useApp();
  const [drafts, setDrafts] = useState(listDrafts());
  if (!drafts.length) return <p class="muted small">{t('editor.noDrafts')}</p>;
  return (
    <ul class="draft-list">
      {drafts.map((d) => (
        <li key={d.id}>
          <button class="link" onClick={() => onOpen(d.id)} disabled={d.id === current}>
            {d.title} <span class="muted small">{new Date(d.updatedAt).toLocaleString()}</span>
          </button>
          {d.id !== current && (
            <button
              class="icon-btn"
              aria-label={t('editor.delete')}
              onClick={async () => {
                if (!(await confirm({ title: t('editor.delete'), message: t('editor.confirmDelete'), confirm: t('editor.delete'), cancel: t('common.cancel'), destructive: true }))) return;
                deleteDraft(d.id);
                setDrafts(listDrafts());
              }}
            >
              🗑️
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

function StatusPanel(props: {
  theme: Theme;
  analysis: Analysis | null;
  busy: boolean;
  draft: Puzzle;
  showAmbiguous: boolean;
  setShowAmbiguous: (v: boolean) => void;
}) {
  const { theme, analysis: a, busy, draft, showAmbiguous, setShowAmbiguous } = props;
  if (!a) return <div class="status">{t('editor.status.computing')}</div>;
  let status: string, cls: string;
  if (!a.solved) [status, cls] = [t('editor.status.blocked'), 'st-bad'];
  else if (a.count === 0) [status, cls] = [t('editor.status.none'), 'st-bad'];
  else if (a.count === 1 && !a.capped) [status, cls] = [t('editor.status.unique'), 'st-ok'];
  else if (a.capped) [status, cls] = [t('editor.status.manyCapped', { n: a.count >= SOLUTION_CAP ? SOLUTION_CAP : a.count }), 'st-warn'];
  else [status, cls] = [t('editor.status.many', { n: a.count }), 'st-warn'];
  const P = draft.friends.length + 1;
  const intended = a.intended;
  let intendedText = '';
  if (intended) {
    if (!intended.complete) intendedText = t('editor.intended.incomplete', { n: Object.keys(draft.solution).length, total: P });
    else if (intended.valid) intendedText = t('editor.intended.ok');
    else {
      const why: string[] = [];
      if (intended.conflicts) why.push(t('editor.why.conflicts'));
      if (intended.falseClues.length) why.push(t('editor.why.clues', { list: intended.falseClues.map((i) => i + 1).join(', ') }));
      if (intended.brokenRules.length) why.push(t('editor.why.rules', { names: intended.brokenRules.map((id) => personName(theme, id)).join(', ') }));
      if (intended.culprits !== 1) why.push(t('editor.why.culprits', { n: intended.culprits }));
      intendedText = t('editor.intended.bad', { why: why.join('; ') });
    }
  }
  return (
    <div class={`status ${busy ? 'status-busy' : ''}`} aria-live="polite">
      <div class="status-row">
        <span class={`st-pill ${cls}`}>{busy ? '⏳ ' : ''}{status}</span>
        {a.solved && <span class="muted small">{a.ms} ms</span>}
      </div>
      {a.culprit && <div>{t('editor.culprit', { name: personName(theme, a.culprit) })}</div>}
      {!a.culprit && a.culprits.length > 1 && (
        <div>{t('editor.culpritOpen', { names: a.culprits.map((id) => personName(theme, id)).join(', ') })}</div>
      )}
      {a.rating && a.difficulty && a.difficulty !== 'unsolvable' && (
        <div>{t('editor.difficulty', { d: t(`diff.${a.difficulty}`), tier: a.rating.tier, steps: a.rating.steps })}</div>
      )}
      {a.difficulty === 'unsolvable' && <div class="warn-text">{t('editor.unsolvable')}</div>}
      {intendedText && <div class={intended?.valid ? 'ok-text' : 'warn-text'}>{intendedText}</div>}
      {a.count > 1 && (
        <label class="toggle-row">
          <span>{t('editor.showAmbiguous')}</span>
          <input type="checkbox" class="switch" checked={showAmbiguous} onChange={(e) => setShowAmbiguous((e.target as HTMLInputElement).checked)} />
        </label>
      )}
      {!!a.issues.length && (
        <ul class="issues">
          {a.issues.map((i, k) => (
            <li key={k} class={i.level === 'error' ? 'issue-error' : 'issue-warn'}>
              {i.level === 'error' ? '⛔' : '⚠️'} {i.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
