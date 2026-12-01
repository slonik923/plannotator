/**
 * The right panel's Comments with the pull request's own comments (DOM_TESTS=1): the agent's notes are not listed,
 * the forge's threads sit in their files by line beside the reviewer's comments, the reviewer's pending comments on
 * the forge are marked pending (once, whether or not the forge lists them in a thread), and the forge's general
 * comments and review summaries sit under Global comments, each opening on the forge in a new tab.
 */
import { afterEach, describe, expect, test } from 'bun:test';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { CodeAnnotation } from '@plannotator/ui/types';
import type { PRReviewThread } from '@plannotator/shared/pr-types';
import { ReviewSidebar, type SidebarForgeComments } from './ReviewSidebar';
import { linkForgeComments } from '../utils/forgeLinks';

const hasDom = typeof document !== 'undefined';
let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  root = null;
  host?.remove();
  host = null;
});

const ann = (id: string, over: Partial<CodeAnnotation> = {}): CodeAnnotation => ({
  id, type: 'comment', scope: 'line', filePath: 'src/a.ts', lineStart: 20, lineEnd: 20, side: 'new', text: `mine ${id}`, createdAt: 1, ...over,
});
const thread = (id: string, line: number, body: string, path = 'src/a.ts'): PRReviewThread => ({
  id, isResolved: false, isOutdated: false, path, line, startLine: null, diffSide: 'RIGHT',
  comments: [{ id: `${id}c`, author: 'ann', body, createdAt: '2026-11-02T10:00:00Z', url: `https://github.com/o/r/pull/7#discussion_${id}` }],
});
const forge: SidebarForgeComments = {
  label: 'GitHub',
  prUrl: 'https://github.com/o/r/pull/7',
  threads: [thread('t1', 30, 'Their remark'), thread('t2', 5, 'My pending remark'), thread('t3', 2, 'Elsewhere', 'src/b.ts')],
  entries: [{ kind: 'review', id: 'r1', author: 'dee', at: '2026-11-03T09:00:00Z', body: 'Looks good overall.', url: 'https://github.com/o/r/pull/7#pullrequestreview-1', state: 'APPROVED' }],
  pending: [{ path: 'src/a.ts', line: 5, body: 'My pending remark' }, { path: 'src/a.ts', line: 40, body: 'Pending, not in a thread yet' }],
};

async function render(annotations: CodeAnnotation[], withForge: SidebarForgeComments | null = forge) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(
      <ReviewSidebar isOpen onClose={() => {}} activeTab="annotations" annotations={annotations} forge={withForge} files={[]}
        selectedAnnotationId={null} onSelectAnnotation={() => {}} onNavigateToAnnotation={() => {}} onDeleteAnnotation={() => {}} onAddGeneralComment={() => true} />,
    );
  });
  return host;
}

describe.skipIf(!hasDom)('the Comments tab with the forge', () => {
  test("the agent's notes are not listed", async () => {
    const el = await render([ann('c1'), ann('n1', { type: 'note', kind: 'risk', text: 'a note' })], null);
    expect(el.textContent).toContain('mine c1');
    expect(el.textContent).not.toContain('a note');
  });

  test("a file's items by line: the forge's threads beside the reviewer's comments, pending ones marked once", async () => {
    const el = await render([ann('c1')]);
    const fileA = [...el.querySelectorAll('div')].find((d) => d.firstElementChild?.textContent === 'a.ts')!;
    const list = fileA.querySelector('.space-y-1')!;
    const order = [...list.children].map((e) =>
      e.getAttribute('data-sidebar-forge-thread') ?? (e.hasAttribute('data-sidebar-forge-pending') ? 'pending' : (e.textContent ?? '').includes('mine c1') ? 'c1' : '?'),
    );
    expect(order).toEqual(['t2', 'c1', 't1', 'pending']);
    expect(fileA.querySelector('[data-sidebar-forge-thread="t2"]')!.textContent).toContain('Pending on GitHub');
    expect(fileA.querySelector('[data-sidebar-forge-thread="t1"]')!.textContent).not.toContain('Pending');
    expect(el.querySelectorAll('[data-sidebar-forge-pending]')).toHaveLength(1);
    expect(el.textContent).toContain('b.ts');
  });

  test("the forge's review summaries are under Global comments, and open on the forge in a new tab", async () => {
    const el = await render([]);
    const entry = el.querySelector('[data-sidebar-forge-entry]')!;
    expect(entry.textContent).toContain('dee');
    expect(entry.textContent).toContain('Approved');
    // The link sits in the opened card, under the whole comment.
    expect(entry.querySelector('a[data-forge-open]')).toBeNull();
    await act(async () => entry.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click());
    const link = entry.querySelector<HTMLAnchorElement>('a[data-forge-open]')!;
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('href')).toBe('https://github.com/o/r/pull/7#pullrequestreview-1');
  });

  test('one idea, one item: a posted comment is listed as its thread, which says where it came from, with its replies on demand', async () => {
    const posted = ann('c9', { lineStart: 30, lineEnd: 30, text: 'Their remark', postedAt: 5, fromNote: { id: 'n1', kind: 'risk', text: 'Their remark' } });
    const replied: typeof forge.threads[number] = {
      ...forge.threads[0]!,
      comments: [...forge.threads[0]!.comments, { id: 'r1', author: 'bob', body: 'Fixed in **abc**.', createdAt: '2026-11-03T10:00:00Z', url: 'https://github.com/o/r/pull/7#r1' }],
    };
    const threads = [replied, ...forge.threads.slice(1)];
    const withLinks: SidebarForgeComments = { ...forge, threads, links: linkForgeComments([posted], threads, forge.pending) };
    const el = await render([posted], withLinks);
    expect(el.textContent).not.toContain('mine c9');
    const card = el.querySelector('[data-sidebar-forge-thread="t1"]')!;
    expect(card.querySelector('[data-forge-thread-origin]')!.textContent).toContain('From Risk');
    expect(card.querySelector('[data-forge-state="posted"]')).not.toBeNull();
    expect(card.querySelector('[data-forge-replies]')).toBeNull();
    await act(async () => card.querySelector<HTMLButtonElement>('[data-forge-replies-toggle]')!.click());
    expect(card.querySelector('[data-forge-replies]')!.textContent).toContain('Fixed in abc.');
  });

  test('a comment of the reviewer that sits in their pending review on the forge is one item, marked pending', async () => {
    const local = ann('c7', { lineStart: 40, lineEnd: 40, text: 'Pending, not in a thread yet' });
    const el = await render([local], { ...forge, links: linkForgeComments([local], forge.threads, forge.pending) });
    expect(el.querySelectorAll('[data-sidebar-forge-pending]')).toHaveLength(0);
    expect(el.textContent).toContain('mine c7'.replace('mine c7', 'Pending, not in a thread yet'));
    expect(el.querySelector('[data-forge-state="pending"]')).not.toBeNull();
  });

  test('a click opens a thread in full, replies too, and shows its line in the code', async () => {
    const long = 'A long remark. '.repeat(30).trim();
    const revealed: Array<[string, number]> = [];
    const threads = [{ ...forge.threads[0]!, comments: [{ ...forge.threads[0]!.comments[0]!, body: long }, { id: 'r1', author: 'bob', body: 'Agreed.', createdAt: '2026-11-03T10:00:00Z', url: 'https://github.com/o/r/pull/7#r1' }] }];
    const el = await render([], { ...forge, threads, entries: [], pending: [], onRevealLine: (path, line) => revealed.push([path, line]) });
    const card = el.querySelector('[data-sidebar-forge-thread="t1"]')!;
    expect(card.querySelector('[data-forge-thread-full]')).toBeNull();
    await act(async () => card.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click());
    expect(card.querySelector('[data-forge-thread-full]')!.textContent).toContain(long);
    expect(card.querySelector('[data-forge-replies]')!.textContent).toContain('Agreed.');
    expect(revealed).toEqual([['src/a.ts', 30]]);
  });

  test("a click opens a general comment in full and asks an open guide's Discussion to show it", async () => {
    const asked: string[] = [];
    const listen = (e: Event) => asked.push((e as CustomEvent<{ id: string }>).detail.id);
    window.addEventListener('plannotator:guide-discussion-reveal', listen);
    try {
      const el = await render([]);
      const entry = el.querySelector('[data-sidebar-forge-entry]')!;
      await act(async () => entry.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click());
      expect(entry.querySelector('[data-forge-entry-full]')!.textContent).toContain('Looks good overall.');
      expect(asked).toEqual(['review:r1']);
    } finally {
      window.removeEventListener('plannotator:guide-discussion-reveal', listen);
    }
  });

  test("the reviewer's own comment shows whole once selected", async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    const mine = ann('c5', { text: 'Long words. '.repeat(40).trim() });
    const draw = (selected: string | null) => root!.render(
      <ReviewSidebar isOpen onClose={() => {}} activeTab="annotations" annotations={[mine]} forge={null} files={[]}
        selectedAnnotationId={selected} onSelectAnnotation={() => {}} onNavigateToAnnotation={() => {}} onDeleteAnnotation={() => {}} />,
    );
    await act(async () => draw(null));
    expect(host.querySelector('[data-sidebar-comment-text]')!.className).toContain('line-clamp-2');
    await act(async () => draw('c5'));
    expect(host.querySelector('[data-sidebar-comment-text]')!.className).not.toContain('line-clamp-2');
  });
});

describe.skipIf(!hasDom)('filtering the Comments tab', () => {
  const filtered: SidebarForgeComments = {
    ...forge,
    me: 'me',
    threads: [
      thread('open', 30, 'Open one'),
      { ...thread('done', 31, 'Resolved one'), isResolved: true },
      { ...thread('mine', 32, 'Answered'), comments: [...thread('mine', 32, 'Answered').comments, { id: 'r', author: 'me', body: 'Me too', createdAt: '2026-11-02T11:00:00Z', url: 'u' }] },
    ],
    pending: [],
    entries: [
      { kind: 'comment', id: 'g1', author: 'ann', at: '2026-11-03T09:00:00Z', body: 'General', url: 'u' },
      { kind: 'comment', id: 'g2', author: 'ci[bot]', isBot: true, at: '2026-11-04T09:00:00Z', body: 'Bot says', url: 'u' },
    ],
  };
  const threadIds = (el: HTMLElement) => [...el.querySelectorAll('[data-sidebar-forge-thread]')].map((e) => e.getAttribute('data-sidebar-forge-thread'));
  const pick = async (el: HTMLElement, option: string) =>
    act(async () => el.querySelector<HTMLButtonElement>(`[data-comment-filter-option="${option}"]`)!.click());

  test('Open, Mine and hiding resolved threads narrow the list; the reviewer\'s own comments always stay', async () => {
    try { localStorage.removeItem('plannotator.review.commentFilter'); } catch { /* none */ }
    const el = await render([ann('c1')], filtered);
    expect(threadIds(el)).toEqual(['open', 'done', 'mine']);
    await pick(el, 'open');
    expect(threadIds(el)).toEqual(['open', 'mine']);
    expect(el.textContent).toContain('mine c1');
    await pick(el, 'mine');
    expect(threadIds(el)).toEqual(['mine']);
    await pick(el, 'all');
    await act(async () => el.querySelector<HTMLButtonElement>('[data-comment-filter-resolved]')!.click());
    expect(threadIds(el)).toEqual(['open', 'mine']);
    await act(async () => el.querySelector<HTMLButtonElement>('[data-comment-filter-resolved]')!.click());
  });

  test("bots' general comments fold into one line under Global comments", async () => {
    const el = await render([], filtered);
    const entries = () => [...el.querySelectorAll('[data-sidebar-forge-entry]')].map((e) => e.textContent ?? '');
    expect(entries().some((t) => t.includes('ci'))).toBe(false);
    await act(async () => el.querySelector<HTMLButtonElement>('[data-forge-bots-toggle]')!.click());
    expect(entries().some((t) => t.includes('ci'))).toBe(true);
  });

  test('Pending lists only what waits in the pending review, and Open leaves out general comments', async () => {
    try { localStorage.removeItem('plannotator.review.commentFilter'); } catch { /* no storage */ }
    const resolved = { ...thread('t4', 50, 'Done already'), isResolved: true };
    const answered = { ...thread('t5', 60, 'Asked me'), comments: [...thread('t5', 60, 'Asked me').comments, { id: 't5r', author: 'Me', body: 'Answered', createdAt: '2026-11-04T10:00:00Z', url: 'u' }] };
    const el = await render([ann('c1')], { ...forge, threads: [...forge.threads, resolved, answered], me: 'me' });
    const ids = () => [...el.querySelectorAll('[data-sidebar-forge-thread]')].map((e) => e.getAttribute('data-sidebar-forge-thread'));
    const pick = async (id: string) => act(async () => el.querySelector<HTMLButtonElement>(`[data-comment-filter-option="${id}"]`)!.click());
    expect(ids()).toContain('t4');
    await pick('open');
    expect(ids()).not.toContain('t4');
    expect(el.textContent).toContain('mine c1');
    // General comments cannot be resolved: Open leaves them out.
    expect(el.querySelector('[data-sidebar-forge-entry]')).toBeNull();
    await pick('mine');
    expect(ids()).toEqual(expect.arrayContaining(['t2', 't5']));
    expect(ids()).not.toContain('t1');
    await pick('pending');
    expect(ids()).toEqual(['t2']);
    await pick('all');
    await act(async () => el.querySelector<HTMLButtonElement>('[data-comment-filter-resolved]')!.click());
    expect(ids()).not.toContain('t4');
    expect(ids()).toContain('t1');
  });
});
