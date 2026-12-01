import { afterEach, describe, expect, test } from 'bun:test';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { PRContext, PRMetadata, PRReviewThread } from '@plannotator/shared/pr-types';
import { chapterThreads, ForgeThreadCard, forgeThreadLineNotes, GuideChapterComments, GuideDiscussion } from './forgeComments';

const hasDom = typeof document !== 'undefined';
let host: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  root = null;
  host?.remove();
  host = null;
});
async function mount(element: React.ReactElement) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(element));
  return host;
}

const pr = { platform: 'github', url: 'https://github.com/o/r/pull/7' } as PRMetadata;
const comment = (id: string, author: string, body: string, at = '2026-11-02T10:00:00Z') => ({ id, author, body, createdAt: at, url: `https://github.com/o/r/pull/7#discussion_${id}` });
const thread = (id: string, over: Partial<PRReviewThread> = {}): PRReviewThread => ({
  id,
  isResolved: false,
  isOutdated: false,
  path: 'src/a.ts',
  line: 12,
  startLine: null,
  diffSide: 'RIGHT',
  comments: [comment(`${id}-1`, 'ann', 'Why is this **cached**?'), comment(`${id}-2`, 'bob', 'Because of the replay.')],
  ...over,
});

describe('forge threads in the guide', () => {
  test('placed under their line and side; a thread with no line is left out', () => {
    const notes = forgeThreadLineNotes([thread('t1'), thread('t2', { diffSide: 'LEFT', line: 4 }), thread('t3', { line: null, startLine: null })], 'GitHub', pr);
    expect(notes.map((n) => [n.id, n.filePath, n.line, n.side])).toEqual([
      ['forge:t1', 'src/a.ts', 12, 'new'],
      ['forge:t2', 'src/a.ts', 4, 'old'],
    ]);
  });

  test('a chapter takes the threads on its files, inside its ranges when it holds a file in parts', () => {
    const all = [thread('in'), thread('out', { line: 90 }), thread('other', { path: 'src/b.ts' }), thread('noline', { line: null })];
    expect(chapterThreads(all, ['src/a.ts']).map((t) => t.id)).toEqual(['in', 'out', 'noline']);
    const ranges = new Map([['src/a.ts', [{ side: 'new' as const, start: 10, end: 20 }]]]);
    expect(chapterThreads(all, ['src/a.ts'], ranges).map((t) => t.id)).toEqual(['in', 'noline']);
  });

  test.skipIf(!hasDom)('a thread card is read only: its comments, and a link that opens it on the forge in a new tab', async () => {
    const el = await mount(<ForgeThreadCard thread={thread('t1')} forge="GitHub" pr={pr} />);
    expect(el.textContent).toContain('ann');
    expect(el.textContent).toContain('Because of the replay.');
    expect(el.querySelector('strong, b')?.textContent).toBe('cached');
    const link = el.querySelector<HTMLAnchorElement>('a[data-forge-open]')!;
    expect(link.getAttribute('href')).toBe('https://github.com/o/r/pull/7#discussion_t1-1');
    expect(link.getAttribute('target')).toBe('_blank');
    expect(el.querySelector('textarea, input')).toBeNull();
  });

  test.skipIf(!hasDom)('a resolved thread starts folded, and opens on Show', async () => {
    const el = await mount(<ForgeThreadCard thread={thread('t1', { isResolved: true })} forge="GitHub" pr={pr} />);
    expect(el.textContent).not.toContain('Because of the replay.');
    await act(async () => [...el.querySelectorAll('button')].find((b) => b.textContent === 'Show')!.click());
    expect(el.textContent).toContain('Because of the replay.');
  });

  test.skipIf(!hasDom)("a chapter's list: one row per thread, with its count of resolved ones", async () => {
    const el = await mount(<GuideChapterComments threads={[thread('t1'), thread('t2', { isResolved: true })]} forge="GitHub" />);
    expect(el.querySelectorAll('[data-guide-chapter-comment]')).toHaveLength(2);
    expect(el.textContent).toContain('Comments on GitHub 2');
    expect(el.textContent).toContain('1 resolved');
    expect((await mount(<GuideChapterComments threads={[]} forge="GitHub" />)).textContent).toBe('');
  });

  test('a preview is plain words: no HTML, Markdown markers, link targets or table rules', async () => {
    const { plainSnippet } = await import('./forgeComments');
    expect(plainSnippet('## Semantic patch approval\nBaseline set from `6085705120` at **d96856b**.')).toBe('Semantic patch approval Baseline set from 6085705120 at d96856b.');
    expect(plainSnippet('<p><a href="https://linear.app/x">VOY-1</a> Plans</p>')).toBe('VOY-1 Plans');
    expect(plainSnippet('### Wiz Scan Summary\n| Scanner | Findings |\n|:---|:---|\n| SAST | 0 |')).toBe('Wiz Scan Summary Scanner Findings SAST 0');
    expect(plainSnippet('See [the docs](https://x.y) and ![img](a.png)')).toBe('See the docs and');
    expect(plainSnippet('Findings&ensp;0 &amp; more&#33;')).toBe('Findings 0 & more!');
    expect(plainSnippet(':warning: **MSW UI preview** was created :eyes:')).toBe('⚠️ MSW UI preview was created 👀');
  });

  test("bots' hidden markers (HTML comments) are not shown, as on the forge", async () => {
    const { visibleBody } = await import('./forgeComments');
    expect(visibleBody('<!-- head:abc -->\nStaleness: fine. <!-- /x -->')).toBe('Staleness: fine.');
  });

  test.skipIf(!hasDom)('the Discussion: folded at first; general comments and review summaries, oldest first, the newest three until Show all', async () => {
    const context = {
      comments: [comment('c1', 'ann', 'First.', '2026-11-01T09:00:00Z'), comment('c2', 'bob', 'Third.', '2026-11-03T09:00:00Z'), comment('c3', 'cy', 'Fifth.', '2026-11-05T09:00:00Z')],
      reviews: [
        { id: 'r1', author: 'dee', state: 'CHANGES_REQUESTED', body: 'Second.', submittedAt: '2026-11-02T09:00:00Z', url: 'https://github.com/o/r/pull/7#pullrequestreview-1' },
        { id: 'r2', author: 'eve', state: 'APPROVED', body: '', submittedAt: '2026-11-04T09:00:00Z' },
        { id: 'r3', author: 'fay', state: 'COMMENTED', body: '', submittedAt: '2026-11-06T09:00:00Z' },
      ],
    } as unknown as PRContext;
    const el = await mount(<GuideDiscussion context={context} pr={pr} />);
    // Folded to one line at first: how many, and who spoke last.
    expect(el.querySelectorAll('[data-guide-discussion-entry]')).toHaveLength(0);
    // A review that only wraps line comments (Commented, no text) is not an entry.
    expect(el.textContent).toContain('last: cy');
    await act(async () => el.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click());
    const authors = () => [...el.querySelectorAll('[data-guide-discussion-entry]')].map((e) => e.querySelector('.font-medium')!.textContent);
    expect(el.textContent).toContain('Discussion on GitHub 5');
    expect(authors()).toEqual(['bob', 'eve', 'cy']);
    await act(async () => [...el.querySelectorAll('button')].find((b) => b.textContent === 'Show all 5')!.click());
    expect(authors()).toEqual(['ann', 'dee', 'bob', 'eve', 'cy']);
    expect(el.textContent).toContain('Changes requested');
    // A verdict with no words is one event line; one with words keeps its text and a coloured badge.
    expect(el.querySelector('[data-review-event="APPROVED"]')!.textContent).toContain('eve approved these changes');
    expect(el.querySelector('[data-review-state="CHANGES_REQUESTED"]')).not.toBeNull();
    expect([...el.querySelectorAll('a[data-forge-open]')].every((a) => a.getAttribute('target') === '_blank')).toBe(true);
  });
});
