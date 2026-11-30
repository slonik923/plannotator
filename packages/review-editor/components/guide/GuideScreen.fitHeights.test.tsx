/**
 * The review app's guide sizes each file to its diff, as the Inbox's reader does (DOM_TESTS=1): GuideScreen passes
 * GuideView `fitFileHeights`, so the diff renderer gets `scrollsWithPage` and reports its height, with no box of its
 * own to scroll inside.
 */
import { afterEach, expect, mock, test } from 'bun:test';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

mock.module('../../workerPool', () => ({
  useIsWorkerPoolReadyOrDisabled: () => true,
  useWorkerPoolThemeSync: () => {},
}));
const rendered: Record<string, unknown>[] = [];
mock.module('../AllFilesCodeView', () => ({
  AllFilesCodeView: (props: Record<string, unknown>) => {
    rendered.push(props);
    return <div data-testid="renderer" />;
  },
}));
import { ReviewStateProvider, type ReviewState } from '../../dock/ReviewStateContext';
import { DEMO_GUIDE_ID } from '../../demoGuide';

const { GuideScreen } = await import('./GuideScreen');

const hasDom = typeof document !== 'undefined';
let root: Root | null = null;
let host: HTMLElement | null = null;
const originalFetch = globalThis.fetch;
afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  root = null;
  host?.remove();
  host = null;
  globalThis.fetch = originalFetch;
});

const file = (path: string) => ({ path, oldPath: path, patch: `diff --git a/${path} b/${path}\n--- a/${path}\n+++ b/${path}\n@@ -1 +1 @@\n-a\n+b\n`, additions: 1, deletions: 1, status: 'modified' });

test.skipIf(!hasDom)('each file of the guide scrolls with the page and reports its height', async () => {
  globalThis.fetch = (async () => new Response(null, { status: 404 })) as unknown as typeof fetch;
  const state = {
    diffStyle: 'unified',
    onDiffStyleChange: () => {},
    isCompactTouchLayout: false,
    files: [file('src/components/Button.tsx')],
    viewedFiles: new Set<string>(),
    allAnnotations: [],
    selectedAnnotationId: null,
    prMetadata: null,
    currentWorktreePath: null,
    generatedFiles: new Set<string>(),
  } as unknown as ReviewState;
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(
    <ReviewStateProvider value={state}>
      <GuideScreen activeGuideJobId={DEMO_GUIDE_ID} jobs={[]} capabilities={null} launchJob={async () => null} killJob={async () => {}} onClose={() => {}} viewedReady />
    </ReviewStateProvider>,
  ));
  await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
  expect(rendered.length).toBeGreaterThan(0);
  const props = rendered[rendered.length - 1]!;
  expect(props.scrollsWithPage).toBe(true);
  expect(typeof props.onContentHeightChange).toBe('function');
});
