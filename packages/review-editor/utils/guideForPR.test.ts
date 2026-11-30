import { describe, expect, test } from 'bun:test';
import type { SavedGuideListEntry } from '@plannotator/shared/guide';
import { pickGuideForPR, planGuideOpen, samePR } from './guideForPR';

const A = 'https://github.com/o/r/pull/1';
const B = 'https://github.com/o/r/pull/2';

const entry = (
  id: string,
  prUrl: string | undefined,
  savedAt: number,
  where: SavedGuideListEntry['where'] = 'other'
): SavedGuideListEntry => ({
  id,
  label: 'PR',
  title: id,
  savedAt,
  progress: { reviewed: 0, total: 1 },
  moved: false,
  where,
  ...(prUrl ? { prUrl } : {}),
});

describe('samePR', () => {
  test('ignores case and a trailing slash', () => {
    expect(samePR(A, `${A.toUpperCase()}/`)).toBe(true);
    expect(samePR(A, B)).toBe(false);
    expect(samePR(A, undefined)).toBe(false);
  });
});

describe('planGuideOpen', () => {
  test('opens a guide of the PR on screen, compared against the PR below it', () => {
    expect(planGuideOpen({ guidePrUrl: A, currentPrUrl: A, scope: 'layer' })).toEqual({
      kind: 'open',
    });
  });

  test('loads another PR before opening its guide', () => {
    expect(planGuideOpen({ guidePrUrl: B, currentPrUrl: A, scope: 'layer' })).toEqual({
      kind: 'switch-pr',
      prUrl: B,
    });
    expect(planGuideOpen({ guidePrUrl: B, currentPrUrl: A, scope: 'full-stack' })).toEqual({
      kind: 'switch-pr',
      prUrl: B,
    });
  });

  test('leaves the whole-stack view before opening this PR’s guide', () => {
    expect(planGuideOpen({ guidePrUrl: A, currentPrUrl: A, scope: 'full-stack' })).toEqual({
      kind: 'switch-scope',
      prUrl: A,
    });
  });

  test('opens a guide in place when there is no PR to compare', () => {
    expect(planGuideOpen({ guidePrUrl: undefined, currentPrUrl: A, scope: 'layer' })).toEqual({
      kind: 'open',
    });
    expect(planGuideOpen({ guidePrUrl: A, currentPrUrl: undefined, scope: undefined })).toEqual({
      kind: 'open',
    });
  });
});

describe('pickGuideForPR', () => {
  test('prefers the newest guide written for the current head', () => {
    const list = [
      entry('old-diff', A, 1, 'diff'),
      entry('new-target', A, 3, 'target'),
      entry('new-diff', A, 2, 'diff'),
    ];
    expect(pickGuideForPR(list, A)?.id).toBe('new-diff');
  });

  test('falls back to the newest guide of the PR, and never picks another PR’s guide', () => {
    expect(
      pickGuideForPR(
        [entry('t1', A, 1, 'target'), entry('t2', A, 2, 'target'), entry('b', B, 9, 'other')],
        A
      )?.id
    ).toBe('t2');
    expect(pickGuideForPR([entry('b', B, 9), entry('local', undefined, 9)], A)).toBeNull();
  });
});
