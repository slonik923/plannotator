import { describe, expect, test } from 'bun:test';
import { ALIGN_HOLD_MS, alignChapterTop, type AlignEnv } from './alignChapterTop';

/** A chapter whose top the test moves, a clock and frames the test steps, and an input target it can fire. */
function setup() {
  let top = 0;
  let clock = 0;
  const frames: Array<() => void> = [];
  const listeners = new Map<string, () => void>();
  const jumps: unknown[] = [];
  const el = {
    isConnected: true,
    scrollIntoView(options: unknown) {
      jumps.push(options);
      top = 0;
    },
    getBoundingClientRect: () => ({ top }),
  } as unknown as Element;
  const env: AlignEnv = {
    now: () => clock,
    frame: (callback) => frames.push(callback),
    input: {
      addEventListener: ((type: string, fn: () => void) => listeners.set(type, fn)) as Window['addEventListener'],
      removeEventListener: ((type: string) => listeners.delete(type)) as Window['removeEventListener'],
    },
  };
  const step = (ms = 16) => {
    clock += ms;
    frames.shift()?.();
  };
  return { el, env, jumps, listeners, step, moveTo: (y: number) => (top = y), pending: () => frames.length };
}

describe('alignChapterTop', () => {
  test('jumps at once, puts the chapter back when the layout moves it, then lets go', () => {
    const t = setup();
    alignChapterTop(t.el, t.env);
    expect(t.jumps).toEqual([{ block: 'start', behavior: 'instant' }]);
    t.step();
    expect(t.jumps).toHaveLength(1);
    t.moveTo(-300); // the folded chapter above shrank, files below mounted
    t.step();
    expect(t.jumps).toHaveLength(2);
    t.moveTo(1); // within tolerance
    t.step();
    expect(t.jumps).toHaveLength(2);
    t.step(ALIGN_HOLD_MS);
    expect(t.pending()).toBe(0);
    expect(t.listeners.size).toBe(0);
  });

  test('the reader scrolling ends the hold at once', () => {
    const t = setup();
    alignChapterTop(t.el, t.env);
    t.listeners.get('wheel')!();
    t.moveTo(-500);
    t.step();
    expect(t.jumps).toHaveLength(1);
    expect(t.pending()).toBe(0);
    expect(t.listeners.size).toBe(0);
  });
});
