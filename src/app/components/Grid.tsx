import { useMemo, useRef } from 'preact/hooks';
import { cellLabel, colOf, neighbors, rowOf, type Model } from '../../engine/model';
import { regionPhrases } from '../../engine/text';
import { lt } from '../../i18n';
import type { BoardState } from '../../storage/progress';
import type { Focus } from '../play/focus';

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
  /** Keyboard cursor / last touched cell. */
  selected?: number | null;
  /** Cells crossed out automatically (row/column of someone placed). */
  autoCross?: Set<number> | null;
  /** Cells the picked-up person can't go to (dimmed so the free ones stand out). */
  unavailable?: Set<number> | null;
  wrong?: Set<number>;
  /** People whose position breaks a clue or a rule. */
  warnPeople?: Set<string>;
  /** Tokens breaking "one per row and column". */
  conflicts?: Set<number>;
  highlight?: GridHighlight | null;
  legendary?: Set<string>;
  /** Person picked up for placing (their token pulses). */
  armed?: string | null;
  /** Person being dragged (their token fades at its origin). */
  lifted?: string | null;
  /** Cell under the finger while dragging. */
  dropTarget?: number | null;
  /** Cell being pressed (instant feedback; deepens while a long-press builds up). */
  pressed?: number | null;
  /** Clue spotlight. */
  focus?: Focus | null;
  /** Brief flash on a cell (e.g. tapping a blocked cell). */
  flash?: { cell: number; key: number } | null;
  /** Legacy tap/long-press handling (editor). The game handles gestures itself. */
  onTap?: (cell: number) => void;
  onLongPress?: (cell: number) => void;
  /** Editor mode: no people layer, show region ids. */
  editor?: boolean;
  /** Extra per-cell overlay colour (editor ambiguity view). */
  cellTint?: Map<number, string>;
  /** Drag-to-paint (editor): called for every cell the pointer goes over while pressed. */
  onPaint?: (cell: number) => void;
}

/** Board cell under a screen point, or null outside the grid. */
export function cellFromPoint(svg: SVGSVGElement, N: number, x: number, y: number): number | null {
  const r = svg.getBoundingClientRect();
  const W = M + N * S + 4;
  const k = r.width / W;
  const col = Math.floor(((x - r.left) / k - M) / S);
  const row = Math.floor(((y - r.top) / k - M) / S);
  if (col < 0 || row < 0 || col >= N || row >= N) return null;
  return row * N + col;
}

/** Screen-space centre and size of a cell (for drag ghosts). */
export function cellRect(svg: SVGSVGElement, N: number, cell: number) {
  const r = svg.getBoundingClientRect();
  const k = r.width / (M + N * S + 4);
  return {
    x: r.left + (M + colOf(N, cell) * S + S / 2) * k,
    y: r.top + (M + rowOf(N, cell) * S + S / 2) * k,
    size: S * k,
  };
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

/** Tap / long-press on cells for the editor. Fires taps from `click`, so no ghost clicks. */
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
      if (onLong)
        timer.current = window.setTimeout(() => {
          fired.current = true;
          onLong(cell);
        }, 450);
    },
    onPointerMove: (e: PointerEvent) => {
      if (start.current && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) clear();
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onClick: () => {
      if (!fired.current) onTap?.(cell);
      fired.current = false;
    },
  });
}

export function Grid(props: Props) {
  const { model: m, board, selected, autoCross, unavailable, wrong, warnPeople, conflicts, highlight, legendary, editor, cellTint, armed, lifted, dropTarget, pressed, focus, flash } = props;
  const night = m.time === 'noche';
  const palette = night ? NIGHT_PALETTE : DAY_PALETTE;
  const colors = useMemo(() => regionColors(m), [m]);
  const press = usePress(props.onTap, props.onLongPress);
  const legacyHits = !!(props.onTap || props.onLongPress);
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
  // Text sizes grow with the board so they stay legible when cells get small on a phone.
  const labelSize = N <= 6 ? 14 : N === 7 ? 16 : 18;
  const showNames = N <= 7;

  const occupant = new Map<number, string>();
  for (const [id, c] of Object.entries(board.placements)) occupant.set(c, id);

  const borders: string[] = [];
  for (let c = 0; c < m.C; c++) {
    const [x, y] = xy(c);
    const r = rowOf(N, c),
      k = colOf(N, c);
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
        if (colOf(N, c) > 0 && m.regionOf[c - 1] === r.index) continue;
        let run = 1;
        while (colOf(N, c) + run < N && m.regionOf[c + run] === r.index) run++;
        if (run > best.run) best = { cell: c, run };
      }
      const name = regionPhrases(theme, m.puzzle.regions[r.index]).name;
      const emoji = m.puzzle.scale === 'town' ? r.location.emoji : '';
      const text = `${emoji ? emoji + ' ' : ''}${editor ? `[${r.id}] ` : ''}${name}`;
      const max = Math.max(3, Math.floor((best.run * S - 10) / (labelSize * 0.62)));
      return { cell: best.cell, text: [...text].length > max ? [...text].slice(0, max - 1).join('') + '…' : text };
    });

  const labelCells = new Set(labels.map((l) => l.cell));

  const objectRects = m.puzzle.objects.map((o, i) => {
    const rows = o.cells.map((c) => c[0]),
      cols = o.cells.map((c) => c[1]);
    const r0 = Math.min(...rows),
      r1 = Math.max(...rows),
      c0 = Math.min(...cols),
      c1 = Math.max(...cols);
    const type = theme.objects.get(o.type);
    return { i, type, x: c0 * S, y: r0 * S, w: (c1 - c0 + 1) * S, h: (r1 - r0 + 1) * S };
  });

  const textFill = night ? '#f1ebff' : '#2a2238';
  const focusCells = focus?.cells ? new Set(focus.cells) : null;
  const focusPeople = new Set(focus?.people ?? []);

  return (
    <svg
      class={`grid ${night ? 'grid-night' : 'grid-day'} ${onPaint ? 'grid-paint' : ''} ${focus ? 'has-focus' : ''}`}
      viewBox={`0 0 ${W} ${W}`}
      role="grid"
      aria-label="Plano"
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
      {Array.from({ length: N }, (_, i) => (
        <g key={`coord${i}`} class="coord">
          <text x={M + i * S + S / 2} y={M - 9} text-anchor="middle">{String.fromCharCode(65 + i)}</text>
          <text x={M - 12} y={M + i * S + S / 2 + 6} text-anchor="middle">{i + 1}</text>
        </g>
      ))}
      <g transform={`translate(${M} ${M})`}>
        {Array.from({ length: m.C }, (_, c) => {
          const [x, y] = xy(c);
          return <rect key={`f${c}`} x={x} y={y} width={S} height={S} fill={palette[colors[m.regionOf[c]] % palette.length]} />;
        })}
        {cellTint &&
          [...cellTint].map(([c, color]) => {
            const [x, y] = xy(c);
            return <rect key={`t${c}`} x={x} y={y} width={S} height={S} fill={color} />;
          })}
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
        {labels.map((l) => {
          const [x, y] = xy(l.cell);
          return (
            <text key={`l${l.cell}`} x={x + 6} y={y + labelSize + 3} class="region-label" fill={textFill} font-size={labelSize}>
              {l.text}
            </text>
          );
        })}
        <path d={thin.join('')} class="grid-thin" />
        <path d={borders.join('')} class="grid-border" />
        {unavailable && !focusCells && unavailable.size > 0 && (
          <path
            class="armed-dim"
            d={[...unavailable]
              .map((c) => {
                const [x, y] = xy(c);
                return `M${x} ${y}h${S}v${S}h${-S}z`;
              })
              .join('')}
          />
        )}
        {!editor &&
          autoCross &&
          [...autoCross].map((c) => {
            if (board.marks[c]) return null;
            const [x, y] = xy(c);
            return <path key={`a${c}`} d={`M${x + 33} ${y + 33}L${x + 67} ${y + 67}M${x + 67} ${y + 33}L${x + 33} ${y + 67}`} class="mark-x mark-auto" />;
          })}
        {!editor &&
          Object.keys(board.marks).map((k) => {
            const c = Number(k);
            const [x, y] = xy(c);
            return <path key={`x${c}`} d={`M${x + 30} ${y + 30}L${x + 70} ${y + 70}M${x + 70} ${y + 30}L${x + 30} ${y + 70}`} class="mark-x" />;
          })}
        {!editor &&
          Object.entries(board.notes).map(([k, ids]) => {
            const c = Number(k);
            if (occupant.has(c) || board.marks[c] || autoCross?.has(c)) return null;
            const [x, y] = xy(c);
            // In the cell carrying the zone's name, notes start below it (room for two rows).
            const dy = labelCells.has(c) && ids.length <= 6 ? labelSize : 0;
            return ids.slice(0, 9).map((id, i) => {
              const nx = x + 20 + (i % 3) * 30,
                ny = y + 34 + dy + Math.floor(i / 3) * 28;
              const mine = armed === id;
              return (
                <g key={`n${c}${id}`} class={`note ${armed ? (mine ? 'note-on' : 'note-off') : ''}`}>
                  {mine && <circle cx={nx} cy={ny - 8} r="15" class="note-ring" />}
                  <text x={nx} y={ny} text-anchor="middle" font-size="24" class="emoji">
                    {theme.characters.get(id)?.emoji ?? '•'}
                  </text>
                </g>
              );
            });
          })}
        {focusCells && (
          <path
            class="focus-dim"
            d={Array.from({ length: m.C }, (_, c) => c)
              .filter((c) => !focusCells.has(c))
              .map((c) => {
                const [x, y] = xy(c);
                return `M${x} ${y}h${S}v${S}h${-S}z`;
              })
              .join('')}
          />
        )}
        {highlight?.empty?.map((c) => {
          const [x, y] = xy(c);
          return <rect key={`he${c}`} x={x + 4} y={y + 4} width={S - 8} height={S - 8} rx="10" class="hl-empty" />;
        })}
        {highlight?.mistakes?.map((c) => {
          const [x, y] = xy(c);
          return <rect key={`hm${c}`} x={x + 4} y={y + 4} width={S - 8} height={S - 8} rx="10" class="hl-mistake" />;
        })}
        {highlight?.place !== undefined &&
          (() => {
            const [x, y] = xy(highlight.place!);
            return <rect x={x + 4} y={y + 4} width={S - 8} height={S - 8} rx="10" class="hl-place" />;
          })()}
        {pressed !== null && pressed !== undefined &&
          (() => {
            const [x, y] = xy(pressed);
            return <rect key={`press-${pressed}`} x={x + 2} y={y + 2} width={S - 4} height={S - 4} rx="12" class="cell-press" />;
          })()}
        {dropTarget !== null && dropTarget !== undefined &&
          (() => {
            const [x, y] = xy(dropTarget);
            return <rect x={x + 3} y={y + 3} width={S - 6} height={S - 6} rx="12" class={m.blocked[dropTarget] ? 'drop-bad' : 'drop-ok'} />;
          })()}
        {[...occupant].map(([c, id]) => {
          const [x, y] = xy(c);
          const ch = theme.characters.get(id);
          const isVictim = id === m.puzzle.victim;
          const shiny = legendary?.has(id);
          const bad = wrong?.has(c) || conflicts?.has(c);
          const warn = !bad && warnPeople?.has(id);
          const name = ch?.name ?? id;
          const cls = [
            'token',
            isVictim && 'token-victim',
            shiny && 'token-shiny',
            bad && 'token-wrong',
            warn && 'token-warn',
            armed === id && 'token-armed',
            lifted === id && 'token-lifted',
            focusPeople.has(id) && 'token-focus',
          ]
            .filter(Boolean)
            .join(' ');
          const cy = showNames ? y + S / 2 - 8 : y + S / 2;
          return (
            <g key={`p${id}`} class={cls} style={{ transformOrigin: `${x + S / 2}px ${cy}px` }}>
              {shiny && <circle cx={x + S / 2} cy={cy + 2} r="46" fill="url(#shine)" class="shine" />}
              <circle cx={x + S / 2} cy={cy} r={showNames ? 32 : 38} class="token-bg" />
              <text x={x + S / 2} y={cy + (showNames ? 13 : 15)} text-anchor="middle" font-size={showNames ? 36 : 44} class="emoji">
                {ch?.emoji ?? '?'}
              </text>
              {showNames && (
                <text x={x + S / 2} y={y + S - 6} text-anchor="middle" class="token-name">
                  {name.length > 9 ? name.slice(0, 8) + '…' : name}
                </text>
              )}
              {shiny && (
                <text x={x + S - 16} y={y + 24} text-anchor="middle" font-size="22" class="emoji sparkle">✨</text>
              )}
            </g>
          );
        })}
        {flash &&
          (() => {
            const [x, y] = xy(flash.cell);
            return <rect key={`flash${flash.key}`} x={x + 3} y={y + 3} width={S - 6} height={S - 6} rx="12" class="cell-flash" />;
          })()}
        {selected !== null && selected !== undefined &&
          (() => {
            const [x, y] = xy(selected);
            return <rect x={x + 2} y={y + 2} width={S - 4} height={S - 4} rx="10" class="cell-cursor" />;
          })()}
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
              {...(legacyHits && !onPaint ? press(c) : {})}
            />
          );
        })}
      </g>
    </svg>
  );
}
