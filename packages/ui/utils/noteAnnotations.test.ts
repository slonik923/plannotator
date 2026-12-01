import { describe, expect, test } from 'bun:test';
import type { CodeAnnotation } from '../types';
import { filterHiddenNotes, isAwaitingWording, markHiddenNotes, noteKindLabel, noteStatuses, orderCommentsAfterNotes, withNoteHidden, withNoteShown, withoutNotes } from './noteAnnotations';

const at = (id: string, type: CodeAnnotation['type'], kind?: string): CodeAnnotation => ({
  id, type, kind, scope: 'line', filePath: 'src/a.ts', lineStart: 1, lineEnd: 1, side: 'new', createdAt: 1, text: id,
});

describe('hiding note groups', () => {
  const list = [at('c', 'comment'), at('risk', 'note', 'risk'), at('used', 'note', 'used-by'), at('plain', 'note'), at('s', 'suggestion')];
  const ids = (l: CodeAnnotation[]) => l.map((a) => a.id);

  test('Notes hidden: every note but "used by" drops out; comments stay in order', () => {
    expect(ids(filterHiddenNotes(list, { notes: true, usedBy: false }))).toEqual(['c', 'used', 's']);
  });

  test('Used by hidden: only "used by" notes drop out', () => {
    expect(ids(filterHiddenNotes(list, { notes: false, usedBy: true }))).toEqual(['c', 'risk', 'plain', 's']);
  });

  test('both shown: the list is unchanged', () => {
    expect(filterHiddenNotes(list, { notes: false, usedBy: false })).toBe(list);
  });

  test('feedback for the agent never carries notes, whatever the switches say', () => {
    expect(ids(withoutNotes(list))).toEqual(['c', 's']);
  });
});

describe('note kind labels', () => {
  test('known kinds read as words', () => {
    expect(['risk', 'question', 'why', 'reuse', 'used-by'].map(noteKindLabel)).toEqual(['Risk', 'Question', 'Why', 'Reuse', 'Used by']);
  });

  test('an unknown kind is capitalised with dashes as spaces; none reads "Note"', () => {
    expect(noteKindLabel('perf-hot-path')).toBe('Perf hot path');
    expect(noteKindLabel(' security ')).toBe('Security');
    expect(noteKindLabel(undefined)).toBe('Note');
    expect(noteKindLabel('')).toBe('Note');
  });
});

describe('comments waiting for the agent\'s wording', () => {
  const fromNote = { id: 'n', kind: 'risk', text: 'Races.' };
  test('a comment from a note waits while its body is empty or a note for Claude is set', () => {
    expect(isAwaitingWording({ type: 'comment', fromNote, text: '' })).toBe(true);
    expect(isAwaitingWording({ type: 'comment', fromNote, text: 'Mine', forClaude: 'Shorter' })).toBe(true);
    expect(isAwaitingWording({ type: 'comment', fromNote, text: 'Mine' })).toBe(false);
    expect(isAwaitingWording({ type: 'comment', text: '' })).toBe(false);
  });
});

describe('a note\'s status from the comment made of it', () => {
  const note = { ...at('n', 'note', 'risk'), text: '  Races with the cache. ', lineStart: 4, lineEnd: 4 };
  const comment = (over: Partial<CodeAnnotation>): CodeAnnotation => ({ ...at('c', 'comment'), lineStart: 4, lineEnd: 4, ...over });

  test('a comment linked by fromNote: In review, or Waiting for Claude while it has a note for Claude', () => {
    const fromNote = { id: 'n', kind: 'risk', text: 'x' };
    expect(noteStatuses([note, comment({ fromNote, text: 'Lock it.' })]).get('n')).toEqual({ state: 'in-review', commentId: 'c', wording: 'you' });
    expect(noteStatuses([note, comment({ fromNote, text: 'Lock it.', forClaude: 'Shorter' })]).get('n')).toEqual({ state: 'waiting', commentId: 'c' });
  });

  test('a comment that went out in a posted review makes the note Posted', () => {
    const fromNote = { id: 'n', kind: 'risk', text: 'x' };
    expect(noteStatuses([note, comment({ fromNote, text: 'Lock it.', postedAt: 5 })]).get('n')).toEqual({ state: 'posted', commentId: 'c', wording: 'you' });
  });

  test('a plain comment on the same file, lines and side with the same text counts too', () => {
    expect(noteStatuses([note, comment({ text: 'Races with the cache.' })]).get('n')).toEqual({ state: 'in-review', commentId: 'c', wording: 'as-note' });
  });

  test('other text, another line or another side is no match', () => {
    expect(noteStatuses([note, comment({ text: 'Something else' })]).has('n')).toBe(false);
    expect(noteStatuses([note, comment({ text: 'Races with the cache.', lineStart: 5, lineEnd: 5 })]).has('n')).toBe(false);
    expect(noteStatuses([note, comment({ text: 'Races with the cache.', side: 'old' })]).has('n')).toBe(false);
  });
});

describe('a comment made from a note sits right after the note', () => {
  test('linked comments move behind their note; the rest keep their order', () => {
    const fromNote = { id: 'n', text: 'x' };
    const list = [{ ...at('c1', 'comment'), fromNote }, at('other', 'comment'), at('n', 'note', 'risk'), at('m', 'note')];
    expect(orderCommentsAfterNotes(list).map((a) => a.id)).toEqual(['other', 'n', 'c1', 'm']);
  });
});

describe('a hidden group keeps its notes in the diff, flagged hidden', () => {
  const risk = at('risk', 'note', 'risk');
  const used = at('used', 'note', 'used-by');
  const list = [at('c', 'comment'), risk, used];
  const none = new Set<string>();

  test('every note of a hidden group stays in the diff as hidden (its dot); the other group and comments do not', () => {
    const marked = markHiddenNotes(list, { groups: { notes: false, usedBy: true }, hiddenIds: none, shownIds: none });
    expect(marked.map((a) => [a.id, !!a.noteCollapsed])).toEqual([['c', false], ['risk', false], ['used', true]]);
  });

  test('the lists still leave a hidden group out, except a note shown on its own', () => {
    const groups = { notes: false, usedBy: true };
    expect(filterHiddenNotes(list, groups).map((a) => a.id)).toEqual(['c', 'risk']);
    expect(filterHiddenNotes(list, groups, new Set(['used'])).map((a) => a.id)).toEqual(['c', 'risk', 'used']);
  });

  test('clicking a dot under a hidden group shows that one note, and only it', () => {
    const groups = { notes: true, usedBy: true };
    const shown = withNoteShown({ hiddenIds: none, shownIds: none }, used, groups);
    expect([...shown.shownIds]).toEqual(['used']);
    const marked = markHiddenNotes(list, { groups, ...shown });
    expect(marked.map((a) => [a.id, !!a.noteCollapsed])).toEqual([['c', false], ['risk', true], ['used', false]]);
  });

  test('a note hidden by itself and shown again needs no override when its group is shown', () => {
    const groups = { notes: false, usedBy: false };
    const hidden = withNoteHidden({ hiddenIds: none, shownIds: none }, 'risk');
    expect([...hidden.hiddenIds]).toEqual(['risk']);
    const shown = withNoteShown(hidden, risk, groups);
    expect(shown.hiddenIds.size).toBe(0);
    expect(shown.shownIds.size).toBe(0);
  });

  test('× on a note shown on its own hides it again', () => {
    const state = withNoteHidden({ hiddenIds: none, shownIds: new Set(['used']) }, 'used');
    expect([...state.hiddenIds]).toEqual(['used']);
    expect(state.shownIds.size).toBe(0);
  });
});
