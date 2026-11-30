import { afterEach, describe, expect, test } from 'bun:test';
import type { CodeAnnotation } from '@plannotator/ui/types';
import { markHiddenNotes } from '@plannotator/ui/utils/noteAnnotations';
import { drawnInGutter, dropNoteGutterMarks, hiddenNoteGutterMarks, keepNoteGutterMarks, noteDotLetter } from './noteGutterMarks';

const note = (over: Partial<CodeAnnotation> & Pick<CodeAnnotation, 'id'>): CodeAnnotation => ({
  type: 'note', scope: 'line', filePath: 'src/a.ts', lineStart: 5, lineEnd: 5, side: 'new', createdAt: 1, text: 'x',
  noteCollapsed: true, ...over,
});

describe('hidden-note gutter marks', () => {
  test('one mark per file, side and line (the note\'s last line), its hidden notes in order', () => {
    const marks = hiddenNoteGutterMarks([
      note({ id: 'risk', kind: 'risk' }),
      note({ id: 'why', kind: 'why', lineStart: 3 }),
      note({ id: 'old', kind: 'used-by', side: 'old' }),
      note({ id: 'shown', noteCollapsed: false }),
      note({ id: 'file', scope: 'file', lineStart: 0, lineEnd: 0 }),
      { ...note({ id: 'comment' }), type: 'comment' },
    ]);
    expect(marks).toEqual([
      { filePath: 'src/a.ts', side: 'new', line: 5, notes: [{ id: 'risk', kind: 'risk' }, { id: 'why', kind: 'why' }] },
      { filePath: 'src/a.ts', side: 'old', line: 5, notes: [{ id: 'old', kind: 'used-by' }] },
    ]);
  });

  test('only hidden line notes leave the card for the gutter; a hidden file note keeps its pill', () => {
    expect(drawnInGutter(note({ id: 'a' }))).toBe(true);
    expect(drawnInGutter(note({ id: 'b', noteCollapsed: false }))).toBe(false);
    expect(drawnInGutter(note({ id: 'c', scope: 'file', lineEnd: 0 }))).toBe(false);
  });

  test('a group hidden by the switch still leaves a dot for each of its notes', () => {
    const notes = [note({ id: 'u1', kind: 'used-by', noteCollapsed: undefined }), note({ id: 'r1', kind: 'risk', noteCollapsed: undefined })];
    const none = new Set<string>();
    const marked = markHiddenNotes(notes, { groups: { notes: false, usedBy: true }, hiddenIds: none, shownIds: none });
    expect(hiddenNoteGutterMarks(marked)).toEqual([{ filePath: 'src/a.ts', side: 'new', line: 5, notes: [{ id: 'u1', kind: 'used-by' }] }]);
  });

  test('a dot carries the kind\'s first letter', () => {
    expect(['risk', 'question', 'why', 'reuse', 'used-by', undefined, 'perf'].map(noteDotLetter)).toEqual(['R', 'Q', 'W', 'R', 'U', 'N', 'P']);
  });
});

const hasDom = typeof document !== 'undefined';
let root: HTMLElement | null = null;
afterEach(() => {
  if (root) dropNoteGutterMarks(root);
  root?.remove();
  root = null;
});

/** A split diff as Pierre draws it: per column, a gutter cell and a content cell sharing `data-line-index`. */
function splitDiff(): HTMLElement {
  const el = document.createElement('div');
  el.innerHTML = `
    <div data-code data-deletions><div data-gutter><div data-column-number="5" data-line-index="4,4"></div></div>
      <div data-content><div data-line="5" data-line-index="4,4"></div></div></div>
    <div data-code data-additions><div data-gutter><div data-column-number="5" data-line-index="4,4"></div><div data-column-number="6" data-line-index="5,5"></div></div>
      <div data-content><div data-line="5" data-line-index="4,4"></div><div data-line="6" data-line-index="5,5"></div></div></div>`;
  document.body.appendChild(el);
  return el;
}

describe.skipIf(!hasDom)('dots in the gutter', () => {
  test('sit in the gutter cell of their line and side, one per note, and a click shows that note', () => {
    root = splitDiff();
    const shown: string[] = [];
    keepNoteGutterMarks(root, hiddenNoteGutterMarks([note({ id: 'risk', kind: 'risk' }), note({ id: 'used', kind: 'used-by' })]), (id) => shown.push(id));
    const cell = root.querySelector('[data-additions] [data-column-number="5"]')!;
    const dots = [...cell.querySelectorAll<HTMLButtonElement>('[data-note-gutter-dot]')];
    expect(dots.map((d) => d.textContent)).toEqual(['R', 'U']);
    expect(dots[0].title).toBe('Show note: Risk');
    expect(dots[1].getAttribute('aria-label')).toBe('Show note: Used by');
    expect(root.querySelector('[data-deletions] [data-note-gutter-dot]')).toBeNull();
    dots[1].click();
    expect(shown).toEqual(['used']);
  });

  test('come back when the line is drawn again, and go when the note is shown', async () => {
    root = splitDiff();
    const marks = hiddenNoteGutterMarks([note({ id: 'risk', kind: 'risk', lineEnd: 6, lineStart: 6 })]);
    keepNoteGutterMarks(root, marks, () => {});
    const gutter = root.querySelector('[data-additions] [data-gutter]')!;
    // Pierre redraws the row: a new gutter cell without the dot.
    gutter.querySelector('[data-column-number="6"]')!.remove();
    const fresh = document.createElement('div');
    fresh.setAttribute('data-column-number', '6');
    fresh.setAttribute('data-line-index', '5,5');
    gutter.appendChild(fresh);
    await new Promise((r) => setTimeout(r, 0));
    expect(fresh.querySelector('[data-note-gutter-dot="risk"]')).not.toBeNull();
    keepNoteGutterMarks(root, [], () => {});
    expect(root.querySelector('[data-note-gutter-dot]')).toBeNull();
  });
});
