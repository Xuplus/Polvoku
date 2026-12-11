import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { pushBack } from '../ui/backstack';

interface Props {
  onClose?: () => void;
  children: ComponentChildren;
  /** sheet: slides up from the bottom · center: card · alert: compact system-style alert. */
  variant?: 'sheet' | 'center' | 'full' | 'alert';
  className?: string;
  label?: string;
  /** Dim the page behind (false keeps the board visible, e.g. for hints). */
  dim?: boolean;
  /** Sheet header. It is also the drag handle for swipe-to-dismiss. */
  title?: ComponentChildren;
}

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const EXIT_MS = 190;

/**
 * Overlay dialog. Closes from the backdrop, the Android back button / Escape and, for
 * sheets, a downward swipe on the grabber. The backdrop only closes when the press
 * also *started* on it: on touch screens the click that follows the tap which opened
 * the sheet lands on the new backdrop and would close it straight away.
 */
export function Modal({ onClose, children, variant = 'sheet', className = '', label, dim = true, title }: Props) {
  const [closing, setClosing] = useState(false);
  const closingRef = useRef(false);
  const pressedBackdrop = useRef(false);
  const touched = useRef(false);
  const panel = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const requestClose = () => {
    if (!onCloseRef.current || closingRef.current) return;
    closingRef.current = true;
    if (reducedMotion()) {
      onCloseRef.current();
      return;
    }
    setClosing(true);
    window.setTimeout(() => onCloseRef.current?.(), EXIT_MS);
  };

  const closable = !!onClose;
  useEffect(() => (closable ? pushBack(requestClose) : undefined), [closable]);
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
  }, []);

  // ---- swipe down to dismiss (sheets) ----
  const drag = useRef<{ y0: number; t0: number; dy: number } | null>(null);
  const setY = (dy: number, animate: boolean) => {
    const el = panel.current;
    if (!el) return;
    el.style.transition = animate ? 'transform 0.26s cubic-bezier(0.2, 0.8, 0.2, 1)' : 'none';
    el.style.transform = dy ? `translateY(${dy}px)` : '';
  };
  const dragHandlers = closable
    ? {
        onPointerDown: (e: PointerEvent) => {
          if ((e.target as HTMLElement).closest('button, a, input, select, textarea')) return;
          drag.current = { y0: e.clientY, t0: performance.now(), dy: 0 };
          (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
        },
        onPointerMove: (e: PointerEvent) => {
          const d = drag.current;
          if (!d) return;
          const raw = e.clientY - d.y0;
          d.dy = raw > 0 ? raw : raw / 5; // rubber band upwards
          setY(d.dy, false);
        },
        onPointerUp: () => {
          const d = drag.current;
          drag.current = null;
          if (!d) return;
          const v = d.dy / Math.max(1, performance.now() - d.t0);
          if (d.dy > 90 || (d.dy > 24 && v > 0.55)) {
            closingRef.current = true;
            const el = panel.current;
            if (el) {
              el.style.transition = `transform ${EXIT_MS}ms ease-in`;
              el.style.transform = 'translateY(110%)';
            }
            setClosing(true);
            window.setTimeout(() => onCloseRef.current?.(), EXIT_MS);
          } else setY(0, true);
        },
        onPointerCancel: () => {
          drag.current = null;
          setY(0, true);
        },
      }
    : {};

  const isSheet = variant === 'sheet';
  return (
    <div
      class={`overlay overlay-${variant} ${dim ? '' : 'overlay-clear'} ${closing ? 'is-closing' : ''}`}
      onPointerDownCapture={() => {
        touched.current = true;
      }}
      onClickCapture={(e) => {
        // A click before any press inside the overlay belongs to the gesture that opened it
        // (e.g. lifting the finger after a long-press): swallow it. Keyboard clicks have detail 0.
        if (!touched.current && e.detail !== 0) {
          e.stopPropagation();
          e.preventDefault();
        }
      }}
      onPointerDown={(e) => {
        pressedBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && pressedBackdrop.current) requestClose();
        pressedBackdrop.current = false;
      }}
    >
      <div
        ref={panel}
        class={`modal modal-${variant} ${className}`}
        role={variant === 'alert' ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
      >
        {isSheet && (
          <div class={`sheet-head ${title ? 'has-title' : ''}`} {...dragHandlers}>
            {closable && <div class="sheet-grabber" aria-hidden="true" />}
            {title && <div class="sheet-title">{title}</div>}
          </div>
        )}
        <div class="modal-body">{children}</div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ alerts

export interface AlertOptions {
  title: string;
  message?: string;
  confirm?: string;
  cancel?: string;
  /** Red confirm button (deleting, restarting…). */
  destructive?: boolean;
}

/** Host for in-app alerts; replaces window.confirm(), which looks foreign in an app. */
export function useAlerts(): [ComponentChildren, (opts: AlertOptions) => Promise<boolean>] {
  const [state, setState] = useState<{ opts: AlertOptions; resolve: (ok: boolean) => void } | null>(null);
  const ask = (opts: AlertOptions) => new Promise<boolean>((resolve) => setState({ opts, resolve }));
  const done = (ok: boolean) => {
    state?.resolve(ok);
    setState(null);
  };
  const el = state ? (
    <Modal variant="alert" onClose={() => done(false)} label={state.opts.title}>
      <div class="alert-text">
        <h2 class="alert-title">{state.opts.title}</h2>
        {state.opts.message && <p class="alert-message">{state.opts.message}</p>}
      </div>
      <div class="alert-actions">
        <button class="alert-btn" onClick={() => done(false)}>{state.opts.cancel}</button>
        <button class={`alert-btn ${state.opts.destructive ? 'alert-destructive' : 'alert-default'}`} onClick={() => done(true)}>
          {state.opts.confirm}
        </button>
      </div>
    </Modal>
  ) : null;
  return [el, ask];
}
