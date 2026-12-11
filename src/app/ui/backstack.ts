/**
 * Back navigation stack. Open sheets and dialogs register a close handler, so the
 * Android back button (and Escape on desktop) closes the topmost one before leaving
 * the screen.
 */
type Handler = () => void;
const stack: Handler[] = [];

export function pushBack(handler: Handler): () => void {
  stack.push(handler);
  return () => {
    const i = stack.lastIndexOf(handler);
    if (i >= 0) stack.splice(i, 1);
  };
}

/** Runs the topmost handler; false when nothing was open. */
export function popBack(): boolean {
  const h = stack[stack.length - 1];
  if (!h) return false;
  h();
  return true;
}

export const hasBackHandlers = () => stack.length > 0;
