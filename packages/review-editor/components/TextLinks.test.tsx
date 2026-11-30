/**
 * Links in review text (DOM_TESTS=1): a code span looks its symbol up only once it is on screen or hovered, links
 * only what the lookup finds, and stays plain code without code navigation; file refs open the file; a PR in the
 * stack switches in place, any other opens its page. The same hooks reach guide prose through guide-viewer.
 */
import { afterEach, describe, expect, test } from 'bun:test';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { GuideTextHooksContext } from '@plannotator/guide-viewer/renderInlineMarkdown';
import { renderInlineMarkdown } from '../utils/renderInlineMarkdown';
import { LinkedCodeSpan, LinkedText, NO_RG_HINT, TextLinkOriginProvider, TextLinksProvider, type SymbolLookup, type TextLinksValue } from './TextLinks';

const hasDom = typeof document !== 'undefined';
let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  root = null;
  host?.remove();
  host = null;
});

function links(over: Partial<TextLinksValue> = {}) {
  const calls = { lookups: [] as string[], symbols: [] as string[], files: [] as [string, number | undefined][], switched: [] as number[] };
  const answers: Record<string, SymbolLookup> = { helperFn3: { count: 1, inDiff: true }, refreshToken: { count: 1, inDiff: true }, parseConfig: { count: 2, inDiff: false }, nowhere: { count: 0, inDiff: false } };
  const value: TextLinksValue = {
    files: ['src/auth/refresh.ts'],
    codeNav: true,
    lookupSymbol: async (symbol) => { calls.lookups.push(symbol); return answers[symbol] ?? { count: 0, inDiff: false }; },
    openSymbol: (symbol) => { calls.symbols.push(symbol); },
    openFile: (path, line) => { calls.files.push([path, line]); },
    prLink: (n) => (n === 7 ? { href: 'https://github.com/a/b/pull/7', switchTo: () => { calls.switched.push(7); } } : n === 9 ? { href: 'https://github.com/a/b/pull/9' } : null),
    ...over,
  };
  return { calls, value };
}

const hooks = {
  code: (text: string, code: React.ReactNode) => <LinkedCodeSpan text={text}>{code}</LinkedCodeSpan>,
  text: (text: string) => <LinkedText text={text} />,
};

async function mount(value: TextLinksValue, markdown: string) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(
    <TextLinksProvider value={value}>
      <GuideTextHooksContext.Provider value={hooks}>
        <p>{renderInlineMarkdown(markdown)}</p>
      </GuideTextHooksContext.Provider>
    </TextLinksProvider>,
  ));
  return host;
}

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

describe.skipIf(!hasDom)('symbols in guide text', () => {
  test('nothing is looked up before the span is hovered (or seen); then it links, styled by where it is defined', async () => {
    const original = globalThis.IntersectionObserver;
    // No visibility here: only the hover may ask.
    (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = undefined;
    try {
      const { calls, value } = links();
      const el = await mount(value, 'Calls `refreshToken` and `parseConfig()` but not `a + b`.');
      await settle();
      expect(calls.lookups).toEqual([]);
      expect(el.querySelectorAll('[data-text-link]')).toHaveLength(0);
      const pending = el.querySelector<HTMLElement>('[data-text-link-pending="refreshToken"]')!;
      await act(async () => pending.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })));
      await settle();
      expect(calls.lookups).toEqual(['refreshToken']);
      const link = el.querySelector<HTMLElement>('[data-text-link="symbol"]')!;
      expect(link.textContent).toBe('refreshToken');
      expect(link.hasAttribute('data-text-link-in-diff')).toBe(true);
      expect(link.className).toContain('decoration-dotted');
      await act(async () => link.click());
      expect(calls.symbols).toEqual(['refreshToken']);
      expect(el.querySelector('[data-text-link-pending="b"]')).toBeNull();
    } finally {
      (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = original;
    }
  });

  function fakeObserver() {
    const observers: { cb: IntersectionObserverCallback; el?: Element }[] = [];
    const original = globalThis.IntersectionObserver;
    (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = class {
      cb: IntersectionObserverCallback;
      el?: Element;
      constructor(cb: IntersectionObserverCallback) { this.cb = cb; observers.push(this as never); }
      observe(el: Element) { this.el = el; }
      disconnect() {}
    };
    const showAll = () => act(async () => {
      for (const o of observers) o.cb([{ isIntersecting: true, target: o.el } as IntersectionObserverEntry], o as never);
      await new Promise((r) => setTimeout(r, 120));
    });
    return { showAll, restore: () => { (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = original; } };
  }

  test('a few spans coming into view are looked up; one defined elsewhere is dashed and muted', async () => {
    const io = fakeObserver();
    try {
      const { calls, value } = links();
      const el = await mount(value, 'See `parseConfig`.');
      expect(calls.lookups).toEqual([]);
      await io.showAll();
      await settle();
      expect(calls.lookups).toEqual(['parseConfig']);
      const link = el.querySelector<HTMLElement>('[data-text-link="symbol"]')!;
      expect(link.hasAttribute('data-text-link-in-diff')).toBe(false);
      expect(link.className).toContain('decoration-dashed');
    } finally {
      io.restore();
    }
  });

  test('a page full of code spans coming into view asks nothing until one is hovered', async () => {
    const io = fakeObserver();
    try {
      const { calls, value } = links();
      const names = Array.from({ length: 12 }, (_, i) => `helperFn${i}`);
      const el = await mount(value, names.map((n) => `\`${n}\``).join(' '));
      await io.showAll();
      expect(calls.lookups).toEqual([]);
      await act(async () => el.querySelector('[data-text-link-pending="helperFn3"]')!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })));
      await settle();
      expect(calls.lookups).toEqual(['helperFn3']);
    } finally {
      io.restore();
    }
  });

  test('the lookup starts from the file the words are about', async () => {
    const original = globalThis.IntersectionObserver;
    (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = undefined;
    try {
      const origins: unknown[] = [];
      const { value } = links({ lookupSymbol: async (_s, origin) => { origins.push(origin); return { count: 1, inDiff: true }; } });
      host = document.createElement('div');
      document.body.appendChild(host);
      root = createRoot(host);
      await act(async () => root!.render(
        <TextLinksProvider value={value}>
          <TextLinkOriginProvider value={{ filePath: 'src/auth/refresh.ts', line: 12 }}>
            <LinkedCodeSpan text="refreshToken"><code>refreshToken</code></LinkedCodeSpan>
          </TextLinkOriginProvider>
        </TextLinksProvider>,
      ));
      await act(async () => host!.querySelector('[data-text-link-pending]')!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })));
      await settle();
      expect(origins).toEqual([{ filePath: 'src/auth/refresh.ts', line: 12 }]);
    } finally {
      (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = original;
    }
  });

  test('with no search backend (no rg) the code stays plain with a hint, and a later hover asks again', async () => {
    const original = globalThis.IntersectionObserver;
    (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = undefined;
    try {
      let installed = false;
      const { calls, value } = links();
      const lookup = value.lookupSymbol;
      value.lookupSymbol = async (symbol, origin) => (installed ? lookup(symbol, origin) : (calls.lookups.push(symbol), { count: 0, inDiff: false, unavailable: true }));
      const el = await mount(value, '`refreshToken`');
      const hover = () => act(async () => el.querySelector('[data-text-link-pending]')!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })));
      await hover();
      await settle();
      const pending = el.querySelector<HTMLElement>('[data-text-link-pending]')!;
      expect(pending.title).toBe(NO_RG_HINT);
      expect(el.querySelector('[data-text-link]')).toBeNull();
      installed = true;
      await hover();
      await settle();
      expect(el.querySelector('[data-text-link="symbol"]')).not.toBeNull();
    } finally {
      (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = original;
    }
  });

  test('without code navigation (no checkout yet) symbols stay plain code and nothing is asked', async () => {
    const { calls, value } = links({ codeNav: false });
    const el = await mount(value, 'Calls `refreshToken`.');
    expect(el.querySelector('[data-text-link-pending]')).toBeNull();
    expect(el.querySelector('code')!.textContent).toBe('refreshToken');
    expect(calls.lookups).toEqual([]);
  });

  test('a symbol code navigation does not find stays plain code', async () => {
    const original = globalThis.IntersectionObserver;
    (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = undefined;
    try {
      const { value } = links();
      const el = await mount(value, '`nowhere`');
      await act(async () => el.querySelector('[data-text-link-pending]')!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })));
      await settle();
      expect(el.querySelector('[data-text-link]')).toBeNull();
    } finally {
      (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = original;
    }
  });
});

describe.skipIf(!hasDom)('a symbol a later PR of the stack adds', () => {
  test('stays code with an "added in #N" chip that opens that PR at the definition', async () => {
    const original = globalThis.IntersectionObserver;
    (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = undefined;
    try {
      const opened: unknown[] = [];
      const laterPR = { number: 1204, url: 'https://github.com/o/r/pull/1204', filePath: 'src/awards/load.ts', line: 12 };
      const { value } = links({
        lookupSymbol: async () => ({ count: 0, inDiff: false, laterPR }),
        openLaterPR: (pr) => { opened.push(pr); },
      });
      const el = await mount(value, 'Uses `loadStandard`.');
      await act(async () => el.querySelector('[data-text-link-pending]')!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })));
      await settle();
      const chip = el.querySelector<HTMLElement>('[data-text-link="later-pr"]')!;
      expect(chip.textContent).toBe('added in #1204');
      expect(el.querySelector('[data-text-link="symbol"]')).toBeNull();
      await act(async () => chip.click());
      expect(opened).toEqual([laterPR]);
    } finally {
      (globalThis as { IntersectionObserver?: unknown }).IntersectionObserver = original;
    }
  });
});

describe.skipIf(!hasDom)('files and PRs in guide text', () => {
  test('a review file in code or plain words opens at its line', async () => {
    const { calls, value } = links();
    const el = await mount(value, 'Open `refresh.ts:12`, or src/auth/refresh.ts:30 directly.');
    const fileLinks = [...el.querySelectorAll<HTMLElement>('[data-text-link="file"]')];
    expect(fileLinks.map((l) => l.textContent)).toEqual(['refresh.ts:12', 'src/auth/refresh.ts:30']);
    for (const link of fileLinks) await act(async () => link.click());
    expect(calls.files).toEqual([['src/auth/refresh.ts', 12], ['src/auth/refresh.ts', 30]]);
  });

  test('a PR in the stack switches in place (Cmd-click keeps the page); another opens its page; an unknown stays text', async () => {
    const { calls, value } = links();
    const el = await mount(value, 'Builds on #7 and #9, unlike #3.');
    const prs = [...el.querySelectorAll<HTMLAnchorElement>('[data-text-link="pr"]')];
    expect(prs.map((a) => [a.textContent, a.getAttribute('href'), a.hasAttribute('data-text-link-in-stack')])).toEqual([
      ['#7', 'https://github.com/a/b/pull/7', true],
      ['#9', 'https://github.com/a/b/pull/9', false],
    ]);
    const plain = new MouseEvent('click', { bubbles: true, cancelable: true });
    await act(async () => { prs[0]!.dispatchEvent(plain); });
    expect(plain.defaultPrevented).toBe(true);
    expect(calls.switched).toEqual([7]);
    const withMeta = new MouseEvent('click', { bubbles: true, cancelable: true, metaKey: true });
    prs[0]!.addEventListener('click', (e) => e.preventDefault()); // keep happy-dom from navigating
    await act(async () => { prs[0]!.dispatchEvent(withMeta); });
    expect(calls.switched).toEqual([7]);
    expect(el.textContent).toContain('#3');
  });
});
