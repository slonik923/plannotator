import { afterEach, describe, expect, test } from 'bun:test';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { GuideHeadBanner } from './GuideHeadBanner';

const hasDom = typeof document !== 'undefined';
let root: Root | null = null;
let host: HTMLElement | null = null;

afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  root = null;
  host?.remove();
});

const show = async (changedFiles: number | null) => {
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => {
    root = createRoot(host!);
    root.render(<GuideHeadBanner change={{ writtenSha: 'abc1234def', currentSha: 'def5678abc', changedFiles }} />);
  });
  return host.textContent;
};

describe('GuideHeadBanner', () => {
  test.skipIf(!hasDom)('says which commit the guide was written for, where the PR is now, and how many files changed', async () => {
    expect(await show(3)).toBe('Written for abc1234 · this PR is now at def5678 · 3 guide files changed since');
  });

  test.skipIf(!hasDom)('one file, no file, and an unknown count read plainly', async () => {
    expect(await show(1)).toContain('1 guide file changed since');
    await act(async () => root?.unmount());
    host?.remove();
    expect(await show(0)).toContain('no guide file changed since');
    await act(async () => root?.unmount());
    host?.remove();
    expect(await show(null)).toBe('Written for abc1234 · this PR is now at def5678');
  });
});
