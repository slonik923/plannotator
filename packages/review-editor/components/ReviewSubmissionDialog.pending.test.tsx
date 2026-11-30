/** The submit dialog names the person's pending review on GitHub and offers to discard it (DOM_TESTS=1). */
import { afterEach, describe, expect, test } from 'bun:test';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { buildPRActionRequest, ReviewSubmissionDialog, type SubmissionTarget } from './ReviewSubmissionDialog';

const hasDom = typeof document !== 'undefined';
let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  root = null;
  host?.remove();
  host = null;
  if (hasDom) document.body.replaceChildren();
});

const target: SubmissionTarget = {
  prUrl: 'https://github.com/o/r/pull/7', prNumber: 7, prTitle: 'T', prRepo: 'o/r',
  fileComments: [], fileLevelComments: [], fileScopedBody: '', fileCount: 0, annotationCount: 0, status: 'pending',
};

describe.skipIf(!hasDom)('a pending review on GitHub', () => {
  test('is named with its comments, submitted together by default, and can be discarded explicitly', async () => {
    const changes: boolean[] = [];
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    const render = async (discard: boolean) => act(async () => root!.render(
      <ReviewSubmissionDialog
        isOpen action="comment" submission={{ targets: [target], orphans: [] }} generalComment="" onGeneralCommentChange={() => {}}
        platformOpenPR={false} onPlatformOpenPRChange={() => {}} onConfirm={() => {}} onCancel={() => {}} isSubmitting={false}
        recoveryPersistsRefresh={false} mrLabel="PR" platformLabel="GitHub"
        pendingReviews={{ [target.prUrl]: { comments: [{ path: 'src/b.ts', line: 9, body: 'Left earlier' }, { path: 'src/c.ts', line: null, body: 'File note' }] } }}
        discardPending={discard} onDiscardPendingChange={(d) => changes.push(d)}
      />,
    ));
    await render(false);
    const box = document.querySelector('[data-pending-review]')!;
    expect(box.textContent).toContain('You have a pending review with 2 comments on GitHub; they will be submitted together.');
    expect(box.textContent).toContain('src/b.ts:9');
    await act(async () => document.querySelector<HTMLInputElement>('[data-pending-review-discard]')!.click());
    expect(changes).toEqual([true]);
    await render(true);
    expect(document.querySelector('[data-pending-review]')!.textContent).toContain('will be discarded before posting');
  });

  test('the request carries the choice only when it is to discard', () => {
    expect(buildPRActionRequest('comment', 'B', target).pendingReview).toBeUndefined();
    expect(buildPRActionRequest('comment', 'B', { ...target, pendingReview: 'discard' }).pendingReview).toBe('discard');
  });
});
