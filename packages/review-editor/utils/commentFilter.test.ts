import { describe, expect, test } from 'bun:test';
import { keepEntry, keepThread, type CommentFilterState } from './commentFilter';

const thread = (isResolved: boolean, ...authors: string[]) => ({
  isResolved,
  comments: authors.map((author, i) => ({ id: `${i}`, author, body: '', createdAt: '', url: '' })),
});
const state = (filter: CommentFilterState['filter'], hideResolved = false): CommentFilterState => ({ filter, hideResolved, me: 'Me' });
const plain = { own: false, pending: false };

describe('keepThread', () => {
  test('All lists everything, unless resolved threads are hidden', () => {
    expect(keepThread(thread(true, 'ann'), plain, state('all'))).toBe(true);
    expect(keepThread(thread(true, 'ann'), plain, state('all', true))).toBe(false);
  });

  test('Open lists unresolved threads', () => {
    expect(keepThread(thread(false, 'ann'), plain, state('open'))).toBe(true);
    expect(keepThread(thread(true, 'ann'), plain, state('open'))).toBe(false);
  });

  test('Mine lists threads the reviewer started, answered, or has pending', () => {
    expect(keepThread(thread(false, 'ann', 'me'), plain, state('mine'))).toBe(true);
    expect(keepThread(thread(false, 'ann'), plain, state('mine'))).toBe(false);
    expect(keepThread(thread(false, 'ann'), { own: true, pending: false }, state('mine'))).toBe(true);
    expect(keepThread(thread(false, 'ann'), { own: false, pending: true }, state('mine'))).toBe(true);
  });

  test('Pending lists only what waits in the pending review', () => {
    expect(keepThread(thread(false, 'me'), plain, state('pending'))).toBe(false);
    expect(keepThread(thread(false, 'me'), { own: true, pending: true }, state('pending'))).toBe(true);
  });
});

describe('keepEntry', () => {
  test('general comments show under All, and the reviewer’s under Mine', () => {
    expect(keepEntry({ author: 'ann' }, state('all'))).toBe(true);
    expect(keepEntry({ author: 'ann' }, state('mine'))).toBe(false);
    expect(keepEntry({ author: 'me' }, state('mine'))).toBe(true);
    expect(keepEntry({ author: 'me' }, state('open'))).toBe(false);
  });
});
