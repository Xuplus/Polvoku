/**
 * Line icons for the app chrome (navigation, toolbars, lists). Drawn on a 24×24 grid
 * with round caps, in the spirit of SF Symbols. Game content keeps using emoji.
 */
const PATHS = {
  back: 'M15 5l-7 7 7 7',
  forward: 'M9 5l7 7-7 7',
  close: 'M6 6l12 12M18 6L6 18',
  more: '', // dots, drawn below
  undo: 'M8.5 13.5L4 9l4.5-4.5M4 9h10a5.5 5.5 0 010 11h-3',
  redo: 'M15.5 13.5L20 9l-4.5-4.5M20 9H10a5.5 5.5 0 000 11h3',
  pencil: 'M4 20l1-4.5L15.5 5a2.1 2.1 0 013 3L8 18.5 4 20zM13.5 7l3 3',
  bulb: 'M9.5 21h5M10 17.5h4M12 3a6 6 0 00-3.6 10.8c.7.6 1.1 1.4 1.1 2.2v1.5h5V16c0-.8.4-1.6 1.1-2.2A6 6 0 0012 3z',
  flame:
    'M12 21c-3.6 0-6-2.5-6-5.8 0-2.6 1.5-4.4 3-6 .3 1.6 1 2.6 2 3.2-.3-3.4 1.3-6.4 4-8.4.2 3 1.4 4.6 2.6 6.2 1 1.4 1.4 2.8 1.4 4.6C19 18.3 16 21 12 21z',
  pause: 'M8.5 5v14M15.5 5v14',
  play: 'M7 4.5v15l12.5-7.5L7 4.5z',
  grid: 'M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z',
  people:
    'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c.4-3.6 3-5.8 6.5-5.8s6.1 2.2 6.5 5.8M16 4.3a3.5 3.5 0 010 6.4M18 14.6c2 .8 3.3 2.7 3.5 5.4',
  trophy:
    'M8 4h8v5a4 4 0 01-8 0V4zM8 6H4.5c0 3 1.5 4.6 3.7 4.9M16 6h3.5c0 3-1.5 4.6-3.7 4.9M12 13v3.5M8.5 20h7M9.5 20c0-2 1-3.5 2.5-3.5s2.5 1.5 2.5 3.5',
  gear:
    'M12 15.2a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4zM12 2.8l1.6 2.4 2.8-.6.6 2.8 2.4 1.6-1.2 2.6 1.2 2.6-2.4 1.6-.6 2.8-2.8-.6L12 21.2l-1.6-2.4-2.8.6-.6-2.8-2.4-1.6 1.2-2.6L4.6 9.8 7 8.2l.6-2.8 2.8.6L12 2.8z',
  help: 'M12 21a9 9 0 100-18 9 9 0 000 18zM9.6 9.3a2.5 2.5 0 014.9.7c0 1.7-2.5 2.2-2.5 3.8M12 17h.01',
  info: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v5.5M12 7.6h.01',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  share: 'M12 15V3.5M7.5 8L12 3.5 16.5 8M5 12.5V19a1.5 1.5 0 001.5 1.5h11A1.5 1.5 0 0019 19v-6.5',
  trash: 'M4.5 6.5h15M9.5 6.5V4.5h5v2M6.5 6.5l.8 13a1.5 1.5 0 001.5 1.5h6.4a1.5 1.5 0 001.5-1.5l.8-13M10 10.5v6M14 10.5v6',
  download: 'M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14',
  upload: 'M12 15V4M7.5 8.5L12 4l4.5 4.5M5 19.5h14',
  restart: 'M4.5 12a7.5 7.5 0 102.2-5.3L4.5 9M4.5 4.5V9H9',
  chat: 'M20 11.5c0 4.1-3.6 7.5-8 7.5-1.2 0-2.4-.2-3.4-.7L4 19.5l1.2-3.7C4.4 14.6 4 13.1 4 11.5 4 7.4 7.6 4 12 4s8 3.4 8 7.5z',
  book: 'M4 5.5C6.5 4 9.5 4 12 5.5v14c-2.5-1.5-5.5-1.5-8 0v-14zM20 5.5C17.5 4 14.5 4 12 5.5v14c2.5-1.5 5.5-1.5 8 0v-14z',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 100-6 3 3 0 000 6z',
  ruler: 'M4 16.5L16.5 4l3.5 3.5L7.5 20 4 16.5zM8 12.5l1.5 1.5M10.5 10l2 2M13 7.5l1.5 1.5',
  cross: 'M7 7l10 10M17 7L7 17',
  warn: 'M12 4L2.8 19.5h18.4L12 4zM12 10v4.5M12 17.2h.01',
  eraser: 'M20 20H9M4.5 15.5l9-9a1.8 1.8 0 012.5 0l3.5 3.5a1.8 1.8 0 010 2.5L12 20H9l-4.5-4.5zM9.5 10.5l5 5',
  sun: 'M12 16a4 4 0 100-8 4 4 0 000 8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  timer: 'M12 21a8 8 0 100-16 8 8 0 000 16zM12 9v4.5l2.5 1.5M9.5 2.5h5',
  sparkles: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z',
  chevronUp: 'M6 15l6-6 6 6',
  chevronDown: 'M6 9l6 6 6-6',
  stats: 'M5 20V12M10 20V5M15 20v-9M20 20v-5',
  lock: 'M6.5 11h11v9h-11zM8.5 11V8a3.5 3.5 0 017 0v3',
  card: 'M3.5 6h17v12h-17zM7 10.5a1.8 1.8 0 103.6 0 1.8 1.8 0 00-3.6 0M5.8 15.5c.4-1.4 1.6-2 3-2s2.6.6 3 2M14 10h4M14 13h3',
} as const;

export type IconName = keyof typeof PATHS;

interface Props {
  name: IconName;
  size?: number;
  stroke?: number;
  class?: string;
  /** Fill the shape instead of stroking it (flame, play…). */
  filled?: boolean;
}

export function Icon({ name, size = 24, stroke = 2, class: cls = '', filled }: Props) {
  return (
    <svg
      class={`icon ${cls}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      stroke-width={stroke}
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {name === 'more' ? (
        <g fill="currentColor" stroke="none">
          <circle cx="5.5" cy="12" r="1.8" />
          <circle cx="12" cy="12" r="1.8" />
          <circle cx="18.5" cy="12" r="1.8" />
        </g>
      ) : (
        <path d={PATHS[name]} />
      )}
    </svg>
  );
}
