/** How long a chapter is held at the top after the jump, while the layout around it settles. */
export const ALIGN_HOLD_MS = 900;
/** How far the chapter may drift before it is put back, in pixels. */
const ALIGN_TOLERANCE_PX = 2;
const STOP_EVENTS = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;

export interface AlignEnv {
  now: () => number;
  frame: (callback: () => void) => void;
  /** Where the reader's own scrolling is heard; it ends the hold. */
  input: Pick<Window, 'addEventListener' | 'removeEventListener'>;
}

const browserEnv = (): AlignEnv => ({
  now: () => performance.now(),
  frame: (callback) => requestAnimationFrame(() => callback()),
  input: window,
});

/**
 * Bring a chapter to the top of its scroller and keep it there for a moment. Folding the chapter above and the next
 * chapter's files mounting move the layout for a few hundred milliseconds: that cancels a smooth scroll halfway and
 * shifts an instant one, so the jump is instant and is repeated whenever the chapter drifts, until the hold ends or
 * the reader scrolls, clicks or types.
 */
export function alignChapterTop(el: Element, env: AlignEnv = browserEnv()): void {
  el.scrollIntoView({ block: 'start', behavior: 'instant' as ScrollBehavior });
  const settled = el.getBoundingClientRect().top;
  const started = env.now();
  let stopped = false;
  const stop = () => {
    stopped = true;
  };
  for (const type of STOP_EVENTS) env.input.addEventListener(type, stop, { passive: true, capture: true });
  const finish = () => {
    for (const type of STOP_EVENTS) env.input.removeEventListener(type, stop, { capture: true });
  };
  const step = () => {
    if (stopped || !el.isConnected || env.now() - started > ALIGN_HOLD_MS) return finish();
    if (Math.abs(el.getBoundingClientRect().top - settled) > ALIGN_TOLERANCE_PX) {
      el.scrollIntoView({ block: 'start', behavior: 'instant' as ScrollBehavior });
    }
    env.frame(step);
  };
  env.frame(step);
}
