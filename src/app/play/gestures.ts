import { useRef, useState } from 'preact/hooks';
import { cellFromPoint } from '../components/Grid';

/**
 * Direct manipulation on the board and the people tray:
 *
 * - tap a cell → onTapCell
 * - long-press a cell → onLongPressCell
 * - drag from an empty cell → paints ✕ (or clears them) across every cell crossed
 * - drag a token (from the board or the tray) → drop it on a cell, or off the board to remove it
 * - tap / long-press a tray token → onTapPerson / onLongPressPerson
 *
 * Board taps fire on pointerup; tray taps use the button's click so the keyboard works too.
 */
export interface GestureOptions {
  svg: () => SVGSVGElement | null;
  N: number;
  enabled: () => boolean;
  occupantAt: (cell: number) => string | null;
  /** May a ✕ drag start here (empty, free cell, nobody armed)? */
  canPaint: (cell: number) => boolean;
  markedAt: (cell: number) => boolean;
  onTapCell: (cell: number) => void;
  onLongPressCell: (cell: number) => void;
  onTapPerson: (person: string) => void;
  onLongPressPerson: (person: string) => void;
  onPaintStart: (cell: number, mark: boolean) => void;
  onPaintCell: (cell: number, mark: boolean) => void;
  onPaintEnd: () => void;
  onDragStart: (person: string) => void;
  /** to = null when dropped off the board. */
  onDrop: (person: string, to: number | null) => void;
}

export interface Ghost {
  person: string;
}

const LONG_MS = 460;

type G = {
  id: number;
  kind: 'pending' | 'paint' | 'drag' | 'done';
  source: 'board' | 'tray';
  x0: number;
  y0: number;
  cell0: number | null;
  person: string | null;
  mark: boolean;
  last: number | null;
  timer: number | null;
  slop: number;
};

/** Cells on the straight path between two cells (so fast swipes don't skip any). */
function path(N: number, a: number, b: number): number[] {
  const r0 = Math.floor(a / N), c0 = a % N, r1 = Math.floor(b / N), c1 = b % N;
  const steps = Math.max(Math.abs(r1 - r0), Math.abs(c1 - c0));
  const out: number[] = [];
  for (let i = 1; i <= steps; i++) {
    const r = Math.round(r0 + ((r1 - r0) * i) / steps);
    const c = Math.round(c0 + ((c1 - c0) * i) / steps);
    const cell = r * N + c;
    if (out[out.length - 1] !== cell) out.push(cell);
  }
  return out;
}

export function useGestures(o: GestureOptions) {
  const g = useRef<G | null>(null);
  const suppressClick = useRef(false);
  // The dragged token follows the finger through a direct style update, not state, so a
  // drag doesn't re-render the whole play screen on every pointer move.
  const [ghost, setGhost] = useState<Ghost | null>(null);
  const ghostPos = useRef({ x: 0, y: 0 });
  const ghostEl = useRef<HTMLElement | null>(null);
  const placeGhost = () => {
    if (ghostEl.current) ghostEl.current.style.transform = `translate3d(${ghostPos.current.x}px, ${ghostPos.current.y}px, 0)`;
  };
  const ghostRef = (el: HTMLElement | null) => {
    ghostEl.current = el;
    placeGhost();
  };
  const [dropTarget, setDropTarget] = useState<number | null>(null);
  const [pressed, setPressed] = useState<number | null>(null);
  const opts = useRef(o);
  opts.current = o;

  const clearTimer = () => {
    if (g.current?.timer) window.clearTimeout(g.current.timer);
    if (g.current) g.current.timer = null;
  };
  const end = () => {
    clearTimer();
    g.current = null;
    setGhost(null);
    setDropTarget(null);
    setPressed(null);
  };
  const cellAt = (x: number, y: number) => {
    const svg = opts.current.svg();
    return svg ? cellFromPoint(svg, opts.current.N, x, y) : null;
  };

  const begin = (e: PointerEvent, source: 'board' | 'tray', cell: number | null, person: string | null) => {
    if (g.current || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return false;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    const state: G = {
      id: e.pointerId,
      kind: 'pending',
      source,
      x0: e.clientX,
      y0: e.clientY,
      cell0: cell,
      person,
      mark: true,
      last: cell,
      timer: null,
      slop: e.pointerType === 'mouse' ? 5 : 9,
    };
    state.timer = window.setTimeout(() => {
      if (g.current !== state || state.kind !== 'pending') return;
      state.kind = 'done';
      suppressClick.current = true;
      setPressed(null);
      if (source === 'board' && cell !== null) opts.current.onLongPressCell(cell);
      if (source === 'tray' && person) opts.current.onLongPressPerson(person);
    }, LONG_MS);
    g.current = state;
    if (source === 'board' && opts.current.enabled()) setPressed(cell);
    return true;
  };

  const startDrag = (s: G, person: string, x: number, y: number) => {
    s.kind = 'drag';
    s.person = person;
    suppressClick.current = true;
    opts.current.onDragStart(person);
    ghostPos.current = { x, y };
    setGhost({ person });
    setDropTarget(cellAt(x, y));
  };

  const move = (e: PointerEvent) => {
    const s = g.current;
    if (!s || e.pointerId !== s.id) return;
    const { clientX: x, clientY: y } = e;
    if (s.kind === 'pending') {
      if (Math.hypot(x - s.x0, y - s.y0) < s.slop) return;
      clearTimer();
      setPressed(null);
      const op = opts.current;
      if (!op.enabled()) {
        s.kind = 'done';
        return;
      }
      if (s.source === 'tray' && s.person) return startDrag(s, s.person, x, y);
      const occ = s.cell0 !== null ? op.occupantAt(s.cell0) : null;
      if (occ) return startDrag(s, occ, x, y);
      if (s.cell0 !== null && op.canPaint(s.cell0)) {
        s.kind = 'paint';
        s.mark = !op.markedAt(s.cell0);
        op.onPaintStart(s.cell0, s.mark);
      } else {
        s.kind = 'done';
        return;
      }
    }
    if (s.kind === 'paint') {
      const c = cellAt(x, y);
      if (c === null || c === s.last) return;
      for (const cell of s.last === null ? [c] : path(opts.current.N, s.last, c)) opts.current.onPaintCell(cell, s.mark);
      s.last = c;
    } else if (s.kind === 'drag') {
      ghostPos.current = { x, y };
      placeGhost();
      setDropTarget(cellAt(x, y)); // re-renders only when the cell changes
    }
  };

  const up = (e: PointerEvent) => {
    const s = g.current;
    if (!s || e.pointerId !== s.id) return;
    const op = opts.current;
    if (s.kind === 'pending' && s.source === 'board' && s.cell0 !== null) op.onTapCell(s.cell0);
    else if (s.kind === 'paint') op.onPaintEnd();
    else if (s.kind === 'drag') op.onDrop(s.person!, cellAt(e.clientX, e.clientY));
    end();
  };

  const cancel = (e: PointerEvent) => {
    const s = g.current;
    if (!s || e.pointerId !== s.id) return;
    if (s.kind === 'paint') opts.current.onPaintEnd();
    end();
  };

  const boardHandlers = {
    onPointerDown: (e: PointerEvent) => {
      const cell = cellAt(e.clientX, e.clientY);
      if (cell === null) return;
      begin(e, 'board', cell, null);
    },
    onPointerMove: move,
    onPointerUp: up,
    onPointerCancel: cancel,
  };

  const trayHandlers = (person: string) => ({
    onPointerDown: (e: PointerEvent) => {
      suppressClick.current = false;
      begin(e, 'tray', null, person);
    },
    onPointerMove: move,
    onPointerUp: up,
    onPointerCancel: cancel,
    onClick: () => {
      if (suppressClick.current) {
        suppressClick.current = false;
        return;
      }
      opts.current.onTapPerson(person);
    },
  });

  return { boardHandlers, trayHandlers, ghost, ghostRef, dropTarget, pressed, dragging: () => g.current?.kind === 'drag' };
}
