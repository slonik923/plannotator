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
    const link = entry.querySelector<HTMLAnchorElement>('a[data-forge-open]')!;
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('href')).toBe('https://github.com/o/r/pull/7#pullrequestreview-1');
  });
});
