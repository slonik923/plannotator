import { describe, expect, test } from 'bun:test';
import type { CodeAnnotation } from '@plannotator/ui/types';
import type { PRReviewThread } from '@plannotator/shared/pr-types';
import { noteStatuses, noteStatusLabel } from '@plannotator/ui/utils/noteAnnotations';
import { forgeStateOf, linkForgeComments, threadOrigin, withForgeStates } from './forgeLinks';

const note: CodeAnnotation = { id: 'n1', type: 'note', kind: 'risk', scope: 'line', filePath: 'src/a.ts', lineStart: 10, lineEnd: 10, side: 'new', text: 'The cache  races.', createdAt: 1 };
const comment = (over: Partial<CodeAnnotation>): CodeAnnotation => ({
  id: 'c1', type: 'comment', scope: 'line', filePath: 'src/a.ts', lineStart: 10, lineEnd: 10, side: 'new', createdAt: 2,
  fromNote: { id: 'n1', kind: 'risk', text: 'The cache  races.' }, ...over,
});
const thread = (id: string, body: string, line = 10, path = 'src/a.ts'): PRReviewThread => ({
  id, isResolved: false, isOutdated: false, path, line, startLine: null, diffSide: 'RIGHT',
  comments: [{ id: `${id}c`, author: 'me', body, createdAt: '2026-11-30T10:00:00Z', url: 'https://github.com/o/r/pull/7#d' }, { id: `${id}r`, author: 'ann', body: 'Fixed.', createdAt: '2026-11-30T11:00:00Z', url: 'https://github.com/o/r/pull/7#r' }],
});

describe('who worded a comment made from a note', () => {
  test('the note\'s words, the reviewer\'s, or the agent\'s', () => {
    const status = (c: CodeAnnotation) => noteStatuses([note, c]).get('n1')!;
    expect(status(comment({ text: 'The cache races.' })).wording).toBe('as-note');
    expect(status(comment({ text: 'Two writers race on the cache.' })).wording).toBe('you');
    expect(status(comment({ text: 'Two writers can race on this cache; a lock?', source: 'claude' })).wording).toBe('claude');
    expect(status(comment({ text: '', forClaude: 'make it kinder' })).wording).toBeUndefined();
  });

  test('the status in words: where it is, and who worded it', () => {
    expect(noteStatusLabel({ state: 'in-review', commentId: 'c', wording: 'you' })).toBe('In review · rephrased by you');
    expect(noteStatusLabel({ state: 'in-review', commentId: 'c', wording: 'claude', onForge: 'pending' })).toBe('Pending on GitHub · rephrased by Claude');
    expect(noteStatusLabel({ state: 'posted', commentId: 'c', wording: 'as-note' })).toBe('Posted · same words');
    expect(noteStatusLabel({ state: 'waiting', commentId: 'c' })).toBe('Waiting for Claude');
  });
});

describe('the reviewer\'s comments on the forge', () => {
  const posted = comment({ text: 'Two writers race on the cache.', postedAt: 5 });

  test('a posted comment is the thread that starts with its words in its file; the thread knows where it came from', () => {
    const links = linkForgeComments([note, posted], [thread('t-other', 'Something else'), thread('t1', 'Two writers race on the cache.', 11), thread('t-elsewhere', 'Two writers race on the cache.', 10, 'src/b.ts')], []);
    expect(links.threadByComment.get('c1')?.id).toBe('t1');
    expect(links.commentByThread.get('t1')?.id).toBe('c1');
    expect(forgeStateOf('c1', links)).toBe('posted');
    expect(threadOrigin(links.threadByComment.get('c1')!, links)).toEqual({ kind: 'risk', fromNote: true, wording: 'you', pending: false });
  });

  test('a comment in the reviewer\'s pending review on the forge is pending, and that pending comment is not listed again', () => {
    const local = comment({ text: 'Two writers race on the cache.' });
    const pending = [{ path: 'src/a.ts', line: 10, body: 'Two writers race on the cache.' }, { path: 'src/a.ts', line: 30, body: 'Another one.' }];
    const links = linkForgeComments([note, local], [], pending);
    expect(forgeStateOf('c1', links)).toBe('pending');
    expect(links.claimedPending.has(pending[0]!)).toBe(true);
    expect(links.claimedPending.has(pending[1]!)).toBe(false);
    const statuses = withForgeStates(noteStatuses([note, local]), links);
    expect(statuses.get('n1')).toMatchObject({ onForge: 'pending', wording: 'you' });
  });

  test('a thread of the reviewer\'s pending review is pending, not posted', () => {
    const links = linkForgeComments([note, posted], [thread('t1', 'Two writers race on the cache.')], []);
    expect(forgeStateOf('c1', links, new Set(['t1']))).toBe('pending');
  });

  test('notes and general comments are never linked', () => {
    const general = comment({ id: 'g', scope: 'general', filePath: '', text: 'Overall fine.' });
    const links = linkForgeComments([note, general], [thread('t1', 'The cache races.')], []);
    expect(links.threadByComment.size).toBe(0);
  });

  test('a note posted in its own words, with no comment in between, is that thread: Posted · same words', () => {
    const links = linkForgeComments([note], [thread('t1', 'The cache races.', 12)], []);
    expect(links.threadByNote.get('n1')?.id).toBe('t1');
    expect(threadOrigin(links.noteByThread.has('t1') ? thread('t1', 'The cache races.', 12) : thread('x', ''), links)).toEqual({ kind: 'risk', fromNote: true, wording: 'as-note', pending: false });
    const statuses = withForgeStates(noteStatuses([note]), links);
    expect(statuses.get('n1')).toMatchObject({ state: 'posted', wording: 'as-note', onForge: 'posted' });
    expect(noteStatusLabel(statuses.get('n1')!)).toBe('Posted · same words');
  });

  test('a note whose words sit in the pending review is pending there, and that pending comment is not listed again', () => {
    const pending = [{ path: 'src/a.ts', line: 10, body: 'The cache races.' }];
    const links = linkForgeComments([note], [], pending);
    expect(links.claimedPending.has(pending[0]!)).toBe(true);
    expect(withForgeStates(new Map(), links).get('n1')).toMatchObject({ onForge: 'pending', wording: 'as-note' });
  });
});
