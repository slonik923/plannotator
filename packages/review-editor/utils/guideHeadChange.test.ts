import { describe, expect, test } from 'bun:test';
import { hashPatchHunks } from '@plannotator/core/diff-files';
import { guideHeadChange, guideVersion } from './guideHeadChange';

const patch = (body: string, index = '1111111..2222222') => `diff --git a/a.ts b/a.ts\nindex ${index} 100644\n--- a/a.ts\n+++ b/a.ts\n@@ -1 +1 @@\n-old\n+${body}\n`;
const WRITTEN = 'a'.repeat(40);
const NOW = 'b'.repeat(40);

describe('guideHeadChange', () => {
  const writtenFor = { headSha: WRITTEN, patchHashes: { 'a.ts': hashPatchHunks(patch('new')), 'b.ts': hashPatchHunks(patch('x')) } };

  test('nothing when the head is the one the guide was written for (a short sha counts), or either is unknown', () => {
    expect(guideHeadChange(writtenFor, WRITTEN, [])).toBeNull();
    expect(guideHeadChange({ ...writtenFor, headSha: WRITTEN.slice(0, 7) }, WRITTEN, [])).toBeNull();
    expect(guideHeadChange(writtenFor, undefined, [])).toBeNull();
    expect(guideHeadChange(undefined, NOW, [])).toBeNull();
  });

  test('counts the guide files whose hunks differ now, or are gone; the index line alone is no change', () => {
    const files = [{ path: 'a.ts', patch: patch('new', '3333333..4444444') }];
    expect(guideHeadChange(writtenFor, NOW, files)).toEqual({ currentSha: NOW, writtenSha: WRITTEN, changedFiles: 1 });
    const changed = [{ path: 'a.ts', patch: patch('newer') }, { path: 'b.ts', patch: patch('x') }];
    expect(guideHeadChange(writtenFor, NOW, changed)?.changedFiles).toBe(1);
  });

  test('without the old patch the count is unknown', () => {
    expect(guideHeadChange({ headSha: WRITTEN, patchHashes: {} }, NOW, [])?.changedFiles).toBeNull();
  });
});

describe('guideVersion', () => {
  const PR = 'https://github.com/o/r/pull/12';
  const writtenFor = { headSha: WRITTEN, prUrl: PR, label: 'PR #12', patchHashes: {} };

  test('this PR at the commit the guide was written for is the current version', () => {
    expect(guideVersion(writtenFor, { prUrl: `${PR}/`, headSha: WRITTEN, files: [] })).toEqual({ kind: 'current', label: 'PR #12', writtenSha: WRITTEN });
  });

  test('this PR at another commit is an older version', () => {
    expect(guideVersion(writtenFor, { prUrl: PR, headSha: NOW, files: [] })).toMatchObject({ kind: 'older', change: { currentSha: NOW, writtenSha: WRITTEN } });
  });

  test('another PR says so, and a guide that names no commit says nothing', () => {
    expect(guideVersion(writtenFor, { prUrl: 'https://github.com/o/r/pull/9', headSha: WRITTEN, files: [] })?.kind).toBe('other-pr');
    expect(guideVersion(undefined, { prUrl: PR, headSha: NOW, files: [] })).toBeNull();
  });
});
