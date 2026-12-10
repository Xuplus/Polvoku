import type { ComponentChildren } from 'preact';
import { useEffect } from 'preact/hooks';

interface Props {
  onClose?: () => void;
  children: ComponentChildren;
  variant?: 'sheet' | 'center' | 'full';
  className?: string;
  label?: string;
  /** Dim the page behind (false keeps the board visible, e.g. for hints). */
  dim?: boolean;
}

/** Overlay dialog. "sheet" slides from the bottom on phones. */
export function Modal({ onClose, children, variant = 'sheet', className = '', label, dim = true }: Props) {
  useEffect(() => {
    if (!onClose) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div class={`overlay overlay-${variant} ${dim ? '' : 'overlay-clear'}`} onClick={(e) => e.target === e.currentTarget && onClose?.()}>
      <div class={`modal modal-${variant} ${className}`} role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </div>
  );
}
