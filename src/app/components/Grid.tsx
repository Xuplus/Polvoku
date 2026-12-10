import { useMemo, useRef } from 'preact/hooks';
import { cellLabel, colOf, neighbors, rowOf, type Model } from '../../engine/model';
import { regionPhrases } from '../../engine/text';
import { lt } from '../../i18n';
import type { BoardState } from '../../storage/progress';

export const DAY_PALETTE = ['#ffe1a1', '#bde0ff', '#c8f0bf', '#ffc6d3', '#dccdff', '#ffd6b0', '#b9eee5', '#eeeeaa', '#e3e3e3'];
export const NIGHT_PALETTE = ['#2d2558', '#14405a', '#1d4630', '#55203d', '#3f2b66', '#4f3b1b', '#13423f', '#3e401b', '#33313d'];

const S = 100; // cell size in SVG units
const M = 30; // margin for coordinates

export interface GridHighlight {
  empty?: number[];
  place?: number;
  mistakes?: number[];
}

interface Props {
  model: Model;
  board: BoardState;
  selected?: number | null;
  autoShade?: boolean;
  wrong?: Set<number>;
  highlight?: GridHighlight | null;
  legendary?: Set<string>;
  onTap?: (cell: number) => void;
  onLongPress?: (cell: number) => void;
  /** Editor mode: no people layer, show region ids. */
  editor?: boolean;
  /** Extra per-cell overlay colour (editor ambiguity view). */
  cellTint?: Map<number, string>;
  /** Drag-to-paint (editor): called for every cell the pointer goes over while pressed. */
  onPaint?: (cell: number) => void;
}

/** Greedy colouring so neighbouring regions never share a colour. */
export function regionColors(m: Model): number[] {
  const adj = m.regions.map(() => new Set<number>());
  for (let c = 0; c < m.C; c++)
    for (const n of neighbors(m.N, c)) if (m.regionOf[n] !== m.regionOf[c]) adj[m.regionOf[c]].add(m.regionOf[n]);
  const colors: number[] = [];
  m.regions.forEach((_, i) => {
    const used = new Set([...adj[i]].map((j) => colors[j]).filter((x) => x !== undefined));
    let k = i % 8;
    for (let tries = 0; tries < 9 && used.has(k); tries++) k = (k + 1) % 9;
    colors[i] = k;
  });
  return colors;
}

function usePress(onTap?: (c: number) => void, onLong?: (c: number) => void) {
  const timer = useRef<number | null>(null);
  const fired = useRef(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const clear = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  return (cell: number) => ({
    onPointerDown: (e: PointerEvent) => {
      fired.current = false;
      start.current = { x: e.clientX, y: e.clientY };
      clear();
      timer.current = window.setTimeout(() => {
        fired.current = true;
        onLong?.(cell);
      }, 430);
    },
    onPointerMove: (e: PointerEvent) => {
      if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 12) clear();
    },
    onPointerUp: () => {
      clear();
      if (!fired.current) onTap?.(cell);
      fired.current = false;
    },
    onPointerLeave: clear,
    onPointerCancel: clear,
    onContextMenu: (e: Event) => e.preventDefault(),
  });
}

export function Grid(props: Props) {
  const { model: m, board, selected, autoShade, wrong, highlight, legendary, editor, cellTint } = props;
  const night = m.time === 'noche';
  const palette = night ? NIGHT_PALETTE : DAY_PALETTE;
  const colors = useMemo(() => regionColors(m), [m]);
  const press = usePress(props.onTap, props.onLongPress);
  const painting = useRef(false);
  const onPaint = props.onPaint;
  const paintAt = (e: PointerEvent) => {
    const el = document.elementFromPoint(e.clientX, e.clientY) as SVGElement | null;
    const c = el?.getAttribute('data-cell');
    if (c !== null && c !== undefined) onPaint?.(Number(c));
  };
  const paintHandlers = onPaint
    ? {
        onPointerDown: (e: PointerEvent) => {
          painting.current = true;
          paintAt(e);
        },
        onPointerMove: (e: PointerEvent) => painting.current && paintAt(e),
        onPointerUp: () => (painting.current = false),
        onPointerLeave: () => (painting.current = false),
        onPointerCancel: () => (painting.current = false),
      }
    : {};
  const N = m.N;
  const W = M + N * S + 4;
  const xy = (cell: number) => [colOf(N, cell) * S, rowOf(N, cell) * S] as const;
  const theme = m.theme;

  const occupant = new Map<number, string>();
  for (const [id, c] of Object.entries(board.placements)) occupant.set(c, id);

  // rows/cols covered by placed people
  const shadeRows = new Set<number>(), shadeCols = new Set<number>();
  if (autoShade) for (const c of Object.values(board.placements)) { shadeRows.add(rowOf(N, c)); shadeCols.add(colOf(N, c)); }

  // region borders
  const borders: string[] = [];
  for (let c = 0; c < m.C; c++) {
    const [x, y] = xy(c);
    const r = rowOf(N, c), k = colOf(N, c);
    const reg = m.regionOf[c];
    if (r === 0 || m.regionOf[c - N] !== reg) borders.push(`M${x} ${y}h${S}`);
    if (r === N - 1 || m.regionOf[c + N] !== reg) borders.push(`M${x} ${y + S}h${S}`);
    if (k === 0 || m.regionOf[c - 1] !== reg) borders.push(`M${x} ${y}v${S}`);
    if (k === N - 1 || m.regionOf[c + 1] !== reg) borders.push(`M${x + S} ${y}v${S}`);
  }
  const thin: string[] = [];
  for (let i = 1; i < N; i++) thin.push(`M${i * S} 0v${N * S}`, `M0 ${i * S}h${N * S}`);

  // region label anchor: the topmost widest horizontal run of the region, truncated to fit it
  const labels = m.regions
    .filter((r) => r.cells.length)
    .map((r) => {
      let best = { cell: r.cells[0], run: 0 };
      for (const c of [...r.cells].sort((a, b) => a - b)) {
        if (colOf(N, c) > 0 && m.regionOf[c - 1] === r.index) continue; // not the start of a run
        let run = 1;
        while (colOf(N, c) + run < N && m.regionOf[c + run] === r.index) run++;
        if (run > best.run) best = { cell: c, run };
      }
      const name = regionPhrases(theme, m.puzzle.regions[r.index]).name;
      const emoji = m.puzzle.scale === 'town' ? r.location.emoji : '';
      const text = `${emoji ? emoji + ' ' : ''}${editor ? `[${r.id}] ` : ''}${name}`;
      const max = Math.max(3, Math.floor((best.run * S - 10) / 8.6));
      return { cell: best.cell, text: [...text].length > max ? [...text].slice(0, max - 1).join('') + '…' : text };
    });

  const objectRects = m.puzzle.objects.map((o, i) => {
    const rows = o.cells.map((c) => c[0]), cols = o.cells.map((c) => c[1]);
    const r0 = Math.min(...rows), r1 = Math.max(...rows), c0 = Math.min(...cols), c1 = Math.max(...cols);
    const type = theme.objects.get(o.type);
    return { i, type, x: c0 * S, y: r0 * S, w: (c1 - c0 + 1) * S, h: (r1 - r0 + 1) * S };
  });

  const textFill = night ? '#f1ebff' : '#2a2238';

  return (
    <svg
      class={`grid ${night ? 'grid-night' : 'grid-day'} ${onPaint ? 'grid-paint' : ''}`}
      viewBox={`0 0 ${W} ${W}`}
      role="grid"
      aria-label="Plano"
      onContextMenu={(e) => e.preventDefault()}
      {...paintHandlers}
    >
      <defs>
        <pattern id="hatch" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="14" stroke={night ? '#ffffff30' : '#00000025'} stroke-width="6" />
        </pattern>
        <radialGradient id="shine">
          <stop offset="0%" stop-color="#fff7b0" stop-opacity="0.95" />
          <stop offset="60%" stop-color="#ff9ef0" stop-opacity="0.45" />
          <stop offset="100%" stop-color="#7cf3ff" stop-opacity="0" />
        </radialGradient>
      </defs>
      {/* coordinates */}
      {Array.from({ length: N }, (_, i) => (
        <g key={`coord${i}`} class="coord">
          <text x={M + i * S + S / 2} y={M - 9} text-anchor="middle">{String.fromCharCode(65 + i)}</text>
          <text x={M - 11} y={M + i * S + S / 2 + 6} text-anchor="middle">{i + 1}</text>
        </g>
      ))}
      <g transform={`translate(${M} ${M})`}>
        {/* cell fills */}
        {Array.from({ length: m.C }, (_, c) => {
          const [x, y] = xy(c);
          return <rect key={`f${c}`} x={x} y={y} width={S} height={S} fill={palette[colors[m.regionOf[c]] % palette.length]} />;
        })}
        {/* shading */}
        {Array.from({ length: m.C }, (_, c) => {
          const r = rowOf(N, c), k = colOf(N, c);
          const sel = selected !== null && selected !== undefined && (rowOf(N, selected) === r || colOf(N, selected) === k);
          const shaded = !occupant.has(c) && (shadeRows.has(r) || shadeCols.has(k));
          if (!sel && !shaded) return null;
          const [x, y] = xy(c);
          return (
            <rect
              key={`s${c}`}
              x={x}
              y={y}
              width={S}
              height={S}
              class={sel ? 'cell-sel' : 'cell-shade'}
            />
          );
        })}
        {cellTint &&
          [...cellTint].map(([c, color]) => {
            const [x, y] = xy(c);
            return <rect key={`t${c}`} x={x} y={y} width={S} height={S} fill={color} />;
          })}
        {/* objects */}
        {objectRects.map((o) => (
          <g key={`o${o.i}`} class={`obj ${o.type?.occupiable ? 'obj-occ' : 'obj-block'}`}>
            <title>{o.type ? lt(o.type.name) : ''}</title>
            <rect x={o.x + 7} y={o.y + 7} width={o.w - 14} height={o.h - 14} rx="14" class="obj-bg" />
            {!o.type?.occupiable && <rect x={o.x + 7} y={o.y + 7} width={o.w - 14} height={o.h - 14} rx="14" fill="url(#hatch)" />}
            <text
              x={o.x + o.w / 2}
              y={o.y + o.h / 2 + (o.type?.occupiable ? -12 : 15)}
              text-anchor="middle"
              font-size={o.type?.occupiable ? 30 : 44}
              class="emoji"
            >
              {o.type?.emoji ?? '?'}
            </text>
          </g>
        ))}
        {/* companions */}
        {[...m.companionCell].map(([id, c]) => {
          const [x, y] = xy(c);
          const comp = theme.companions.get(id);
          return (
            <g key={`k${id}`} class="companion">
              <circle cx={x + S / 2} cy={y + S / 2} r="34" class="companion-bg" />
              <text x={x + S / 2} y={y + S / 2 + 15} text-anchor="middle" font-size="42" class="emoji">{comp?.emoji ?? '🐾'}</text>
            </g>
          );
        })}
        {/* region labels */}
        {labels.map((l) => {
          const [x, y] = xy(l.cell);
          return (
            <text key={`l${l.cell}`} x={x + 6} y={y + 17} class="region-label" fill={textFill}>
              {l.text}
            </text>
          );
        })}
        <path d={thin.join('')} class="grid-thin" />
        <path d={borders.join('')} class="grid-border" />
        {/* marks & notes */}
        {!editor &&
          Object.keys(board.marks).map((k) => {
            const c = Number(k);
            const [x, y] = xy(c);
            return <path key={`x${c}`} d={`M${x + 28} ${y + 28}L${x + 72} ${y + 72}M${x + 72} ${y + 28}L${x + 28} ${y + 72}`} class="mark-x" />;
          })}
        {!editor &&
          Object.entries(board.notes).map(([k, ids]) => {
            const c = Number(k);
            if (occupant.has(c)) return null;
            const [x, y] = xy(c);
            return ids.slice(0, 9).map((id, i) => (
              <text
                key={`n${c}${id}`}
                x={x + 20 + (i % 3) * 30}
                y={y + 34 + Math.floor(i / 3) * 28}
                text-anchor="middle"
                font-size="22"
                class="emoji note"
              >
                {theme.characters.get(id)?.emoji ?? '•'}
              </text>
            ));
          })}
        {/* hint highlights */}
        {highlight?.empty?.map((c) => {
          const [x, y] = xy(c);
          return <rect key={`he${c}`} x={x + 4} y={y + 4} width={S - 8} height={S - 8} rx="10" class="hl-empty" />;
        })}
        {highlight?.mistakes?.map((c) => {
          const [x, y] = xy(c);
          return <rect key={`hm${c}`} x={x + 4} y={y + 4} width={S - 8} height={S - 8} rx="10" class="hl-mistake" />;
        })}
        {highlight?.place !== undefined && (() => {
          const [x, y] = xy(highlight.place!);
          return <rect x={x + 4} y={y + 4} width={S - 8} height={S - 8} rx="10" class="hl-place" />;
        })()}
        {/* people */}
        {[...occupant].map(([c, id]) => {
            const [x, y] = xy(c);
            const ch = theme.characters.get(id);
            const isVictim = id === m.puzzle.victim;
            const shiny = legendary?.has(id);
            const bad = wrong?.has(c);
            const name = ch?.name ?? id;
            return (
              <g key={`p${id}`} class={`token ${isVictim ? 'token-victim' : ''} ${shiny ? 'token-shiny' : ''} ${bad ? 'token-wrong' : ''}`}>
                {shiny && <circle cx={x + S / 2} cy={y + S / 2 - 6} r="46" fill="url(#shine)" class="shine" />}
                <circle cx={x + S / 2} cy={y + S / 2 - 8} r="32" class="token-bg" />
                <text x={x + S / 2} y={y + S / 2 + 5} text-anchor="middle" font-size="36" class="emoji">{ch?.emoji ?? '?'}</text>
                <text x={x + S / 2} y={y + S - 6} text-anchor="middle" class="token-name">
                  {name.length > 9 ? name.slice(0, 8) + '…' : name}
                </text>
                {shiny && (
                  <text x={x + S - 16} y={y + 24} text-anchor="middle" font-size="22" class="emoji sparkle">✨</text>
                )}
              </g>
            );
          })}
        {selected !== null && selected !== undefined && (() => {
          const [x, y] = xy(selected);
          return <rect x={x + 2} y={y + 2} width={S - 4} height={S - 4} rx="8" class="cell-cursor" />;
        })()}
        {/* hit targets */}
        {Array.from({ length: m.C }, (_, c) => {
          const [x, y] = xy(c);
          return (
            <rect
              key={`h${c}`}
              x={x}
              y={y}
              width={S}
              height={S}
              class="hit"
              role="gridcell"
              aria-label={cellLabel(N, c)}
              data-cell={c}
              {...(onPaint ? {} : press(c))}
            />
          );
        })}
      </g>
    </svg>
  );
}
