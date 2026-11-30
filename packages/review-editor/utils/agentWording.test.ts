import { describe, expect, test } from 'bun:test';
import type { CodeAnnotation } from '@plannotator/ui/types';
import { isAwaitingWording } from '@plannotator/ui/utils/noteAnnotations';
import { applyAgentWordings, buildCommentFromNote, exportWordingRequests } from './agentWording';

const note: CodeAnnotation = {
  id: 'note-1', type: 'note', kind: 'risk', scope: 'line', filePath: 'src/a.ts', lineStart: 7, lineEnd: 8, side: 'new',
  createdAt: 1, text: 'Races with the cache.\nDetail.', source: 'claude-code',
};

describe('a comment made from a note', () => {
  test('lands on the note\'s lines, linked to the note, and waits while a note for Claude is set', () => {
    const comment = buildCommentFromNote(note, { text: '', forClaude: '  Ask about the lock  ' }, { id: 'c1', createdAt: 5, author: 'me' })!;
    expect(comment).toMatchObject({
      id: 'c1', type: 'comment', scope: 'line', filePath: 'src/a.ts', lineStart: 7, lineEnd: 8, side: 'new',
      fromNote: { id: 'note-1', kind: 'risk', text: 'Races with the cache.\nDetail.' }, forClaude: 'Ask about the lock', author: 'me',
    });
    expect(comment.text).toBeUndefined();
    expect(isAwaitingWording(comment)).toBe(true);
  });

  test('with only the reviewer\'s words it is postable at once', () => {
    const comment = buildCommentFromNote(note, { text: 'Lock this.', forClaude: '' }, { id: 'c2', createdAt: 5 })!;
    expect(comment.forClaude).toBeUndefined();
    expect(isAwaitingWording(comment)).toBe(false);
  });

  test('needs at least one of the two fields', () => {
    expect(buildCommentFromNote(note, { text: ' ', forClaude: '' }, { id: 'c3', createdAt: 5 })).toBeNull();
  });
});

describe('the agent\'s wording replaces the draft', () => {
  const draft = buildCommentFromNote(note, { text: '', forClaude: 'Make it short' }, { id: 'draft-1', createdAt: 5 })!;
  const other: CodeAnnotation = { id: 'mine', type: 'comment', scope: 'line', filePath: 'src/b.ts', lineStart: 1, lineEnd: 1, side: 'new', createdAt: 2, text: 'x' };
  const answer: CodeAnnotation = {
    id: 'ext-1', type: 'comment', scope: 'line', filePath: 'src/a.ts', lineStart: 7, lineEnd: 8, side: 'new', createdAt: 9,
    text: 'Guard the cache with the lock.', source: 'claude-code', replaces: 'draft-1', forClaude: 'stray',
  };

  test('in the draft\'s place, keeping fromNote and dropping forClaude, so it posts', () => {
    const { local, external } = applyAgentWordings([draft, other], [note, answer]);
    expect(local.map((a) => a.id)).toEqual(['ext-1', 'mine']);
    expect(local[0]).toMatchObject({ text: 'Guard the cache with the lock.', fromNote: { id: 'note-1', kind: 'risk' } });
    expect(local[0].forClaude).toBeUndefined();
    expect(isAwaitingWording(local[0])).toBe(false);
    expect(external.map((a) => a.id)).toEqual(['note-1']);
  });

  test('an answer naming no held draft stays an ordinary external comment', () => {
    const stray = { ...answer, replaces: 'gone' };
    const { local, external } = applyAgentWordings([other], [stray]);
    expect(local).toEqual([other]);
    expect(external).toEqual([stray]);
  });
});

describe('the agent is asked for its wording', () => {
  test('with the note, the instruction, the draft id and how to answer', () => {
    const draft = buildCommentFromNote(note, { text: 'Rough idea', forClaude: 'Make it short' }, { id: 'draft-1', createdAt: 5 })!;
    const done = { ...draft, id: 'done', forClaude: undefined };
    const md = exportWordingRequests([note, draft, done], 'http://localhost:1234');
    expect(md).toContain('draft-1');
    expect(md).not.toContain('`done`');
    expect(md).toContain('From Risk note');
    expect(md).toContain('Races with the cache.');
    expect(md).toContain('Note for Claude: Make it short');
    expect(md).toContain('Rough idea');
    expect(md).toContain('http://localhost:1234/api/external-annotations');
    expect(md).toContain('"replaces":"draft-1"');
    expect(md).toContain('"type":"comment"');
  });

  test('nothing when no comment waits', () => {
    expect(exportWordingRequests([note], 'http://x')).toBe('');
  });
});
