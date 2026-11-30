import { afterEach, describe, expect, test } from 'bun:test';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { CodeAnnotation } from '@plannotator/ui/types';
import { configStore } from '@plannotator/ui/config';
import { GuideChapterNotes, groupChapterNotes, usedByVerdict } from './GuideChapterNotes';

const ann = (over: Partial<CodeAnnotation> & Pick<CodeAnnotation, 'id' | 'type' | 'filePath'>): CodeAnnotation => ({
  scope: 'line', lineStart: 1, lineEnd: 1, side: 'new', createdAt: 1, text: over.id, ...over,
});

const annotations: CodeAnnotation[] = [
  ann({ id: 'other-chapter', type: 'note', kind: 'risk', filePath: 'src/z.ts' }),
  ann({ id: 'comment', type: 'comment', filePath: 'src/a.ts' }),
  ann({ id: 'why-b', type: 'note', kind: 'why', filePath: 'src/b.ts', lineStart: 2, lineEnd: 2 }),
  ann({ id: 'risk-a', type: 'note', kind: 'risk', filePath: 'src/a.ts', lineStart: 9, lineEnd: 9, text: 'Races with the cache.\nMore detail.' }),
  ann({ id: 'custom', type: 'note', kind: 'perf', filePath: 'src/a.ts' }),
  ann({ id: 'risk-a-early', type: 'note', kind: 'risk', filePath: 'src/a.ts', lineStart: 3, lineEnd: 4 }),
  ann({ id: 'used-a', type: 'note', kind: 'used-by', filePath: 'src/a.ts', lineStart: 5, lineEnd: 5, text: 'Called by the worker.' }),
];
const chapterFiles = ['src/a.ts', 'src/b.ts'];

describe('a chapter that holds only parts of a file lists only the notes inside them', () => {
  const ranges = new Map([['src/a.ts', [{ side: 'new' as const, start: 3, end: 6 }]]]);

  test('ranged file: notes on lines inside the ranges; whole files are unaffected', () => {
    const ids = (g: ReturnType<typeof groupChapterNotes>) => g.flatMap((x) => x.notes.map((n) => n.id));
    // risk-a-early (3-4) and used-a (5) sit inside 3-6; risk-a (9) and custom (line 1) do not; why-b is on a whole file.
    expect(ids(groupChapterNotes(annotations, chapterFiles, 'notes', ranges))).toEqual(['risk-a-early', 'why-b']);
    expect(ids(groupChapterNotes(annotations, chapterFiles, 'used-by', ranges))).toEqual(['used-a']);
  });

  test('a note on the other side is not in a ranged chapter; a note on the whole file is in every chapter showing it', () => {
    const old = [ann({ id: 'old-side', type: 'note', kind: 'risk', filePath: 'src/a.ts', lineStart: 4, lineEnd: 4, side: 'old' }), ann({ id: 'file-level', type: 'note', kind: 'risk', filePath: 'src/a.ts', scope: 'file', lineStart: 0, lineEnd: 0 })];
    expect(groupChapterNotes(old, ['src/a.ts'], 'notes', ranges).flatMap((g) => g.notes.map((n) => n.id))).toEqual(['file-level']);
    expect(groupChapterNotes(old, ['src/a.ts'], 'notes').flatMap((g) => g.notes.map((n) => n.id)).sort()).toEqual(['file-level', 'old-side']);
  });
});

describe('a chapter lists its own notes', () => {
  test('notes on the chapter files, by group: known kinds first, then by file and line', () => {
    const notes = groupChapterNotes(annotations, chapterFiles, 'notes');
    expect(notes.map((g) => [g.kind, g.notes.map((n) => n.id)])).toEqual([
      ['risk', ['risk-a-early', 'risk-a']],
      ['why', ['why-b']],
      ['perf', ['custom']],
    ]);
    expect(groupChapterNotes(annotations, chapterFiles, 'used-by').map((g) => g.notes.map((n) => n.id))).toEqual([['used-a']]);
  });

  test('a chapter without notes draws nothing', () => {
    expect(groupChapterNotes(annotations, ['src/none.ts'])).toEqual([]);
  });
});

const hasDom = typeof document !== 'undefined';
let root: Root | null = null;
let host: HTMLElement | null = null;
const saved = { notes: configStore.get('reviewShowNotes'), usedBy: configStore.get('reviewShowUsedBy') };
afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  root = null;
  host?.remove();
  host = null;
  configStore.set('reviewShowNotes', saved.notes);
  configStore.set('reviewShowUsedBy', saved.usedBy);
});

async function mount(element: React.ReactElement) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(element));
  return host;
}

describe.skipIf(!hasDom)('the chapter notes list', () => {
  test('two sections; each note as file:line and its first line; a click reveals it', async () => {
    configStore.set('reviewShowNotes', true);
    configStore.set('reviewShowUsedBy', true);
    const revealed: string[] = [];
    const el = await mount(<GuideChapterNotes annotations={annotations} chapterFiles={chapterFiles} onReveal={(id) => revealed.push(id)} />);
    const notes = el.querySelector('[data-guide-chapter-notes-section="notes"]')!;
    const usedBy = el.querySelector('[data-guide-chapter-notes-section="used-by"]')!;
    expect(notes.textContent).toContain('Notes in this chapter');
    expect(usedBy.textContent).toContain('Used by');
    expect(notes.querySelector('[data-guide-chapter-note="used-a"]')).toBeNull();
    expect(usedBy.querySelector('[data-guide-chapter-note="used-a"]')).not.toBeNull();
    expect(notes.querySelectorAll('[data-guide-note-kind]')).toHaveLength(4);
    expect(notes.querySelector('[data-guide-chapter-note="risk-a"] [data-guide-note-kind]')!.textContent).toBe('Risk');
    const item = el.querySelector<HTMLButtonElement>('[data-guide-chapter-note="risk-a"]')!;
    expect(item.getAttribute('title')).toBe('src/a.ts:9');
    expect(item.textContent).toContain('Races with the cache.');
    expect(item.textContent).not.toContain('More detail.');
    expect(el.querySelector('[data-guide-chapter-note="other-chapter"]')).toBeNull();
    expect(el.querySelector('[data-guide-chapter-note="comment"]')).toBeNull();
    await act(async () => item.click());
    expect(revealed).toEqual(['risk-a']);
  });

  test('each section\'s button hides and shows only its own group', async () => {
    configStore.set('reviewShowNotes', true);
    configStore.set('reviewShowUsedBy', true);
    const el = await mount(<GuideChapterNotes annotations={annotations} chapterFiles={chapterFiles} onReveal={() => {}} />);
    const toggle = (group: string) => el.querySelector<HTMLButtonElement>(`[data-guide-chapter-notes-toggle="${group}"]`)!;
    expect(toggle('used-by').textContent).toBe('Hide used by');
    await act(async () => toggle('used-by').click());
    expect(configStore.get('reviewShowUsedBy')).toBe(false);
    expect(configStore.get('reviewShowNotes')).toBe(true);
    expect(el.querySelector('[data-guide-chapter-note="used-a"]')).toBeNull();
    expect(el.querySelector('[data-guide-chapter-note="risk-a"]')).not.toBeNull();
    expect(toggle('used-by').textContent).toBe('Show used by');
    expect(el.querySelector('[data-guide-chapter-notes-count="used-by"]')!.textContent).toBe('1 hidden');
    await act(async () => toggle('notes').click());
    expect(configStore.get('reviewShowNotes')).toBe(false);
    expect(el.querySelector('[data-guide-chapter-note="risk-a"]')).toBeNull();
  });
});

describe('a used-by note states a verdict in its words', () => {
  test('code, later PR, tests only, own file, none', () => {
    expect(usedByVerdict('`a` — this PR: B.tsx; tests B.test.tsx.')).toBe('code');
    expect(usedByVerdict('`a` — this PR: tests B.test.tsx.')).toBe('tests');
    expect(usedByVerdict('`a` — used in a later PR: C.tsx.')).toBe('later');
    expect(usedByVerdict('`a` — only in its own file.')).toBe('self');
    expect(usedByVerdict('`a` — no callers.')).toBe('none');
    expect(usedByVerdict('Called by the worker.')).toBeUndefined();
  });
});
