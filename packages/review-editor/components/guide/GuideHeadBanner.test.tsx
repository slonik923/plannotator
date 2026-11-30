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

const render = async (node: React.ReactElement) => {
  if (root) await act(async () => root?.unmount());
  host?.remove();
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => {
    root = createRoot(host!);
    root.render(node);
  });
  return host.textContent;
};
const older = (changedFiles: number | null) =>
  render(<GuideHeadBanner version={{ kind: 'older', label: 'PR #12', change: { writtenSha: 'abc1234def', currentSha: 'def5678abc', changedFiles } }} />);

describe('GuideHeadBanner', () => {
  test.skipIf(!hasDom)('an older version names both commits and how many guide files changed', async () => {
    expect(await older(3)).toBe('Written for an older version: PR #12 at abc1234 · this PR is now at def5678 · 3 guide files changed since');
    expect(await older(1)).toContain('1 guide file changed since');
    expect(await older(0)).toContain('no guide file changed since');
    expect(await older(null)).toBe('Written for an older version: PR #12 at abc1234 · this PR is now at def5678');
  });

  test.skipIf(!hasDom)('the current version and another PR say so', async () => {
    expect(await render(<GuideHeadBanner version={{ kind: 'current', label: 'PR #12', writtenSha: 'abc1234def' }} />)).toBe(
      'Written for PR #12 at abc1234 · the PR\u2019s current version',
    );
    expect(await render(<GuideHeadBanner version={{ kind: 'other-pr', label: 'PR #9', writtenSha: 'abc1234def' }} />)).toBe(
      'Written for PR #9 at abc1234 · not the PR on screen',
    );
  });

  test.skipIf(!hasDom)('Regenerate shows only on a guide that is not current', async () => {
    await render(<GuideHeadBanner version={{ kind: 'current', writtenSha: 'abc1234' }} onRegenerate={() => {}} />);
    expect(host?.querySelector('button')).toBeNull();
    await older(2);
    expect(host?.querySelector('button')).toBeNull();
    await render(<GuideHeadBanner version={{ kind: 'older', change: { writtenSha: 'a1b2c3d4', currentSha: 'e5f6a7b8', changedFiles: 2 } }} onRegenerate={() => {}} />);
    expect(host?.querySelector('button')?.textContent).toBe('Regenerate');
  });
});
