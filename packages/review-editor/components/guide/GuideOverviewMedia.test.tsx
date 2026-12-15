import { afterEach, describe, expect, test } from 'bun:test';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { PRMetadata } from '@plannotator/shared/pr-types';
import type { PRArtifact } from '../../utils/prArtifacts';
import { GuideOverviewMedia } from './GuideOverviewMedia';

const hasDom = typeof document !== 'undefined';

const pr = { platform: 'github', host: 'github.com', url: 'https://github.com/o/r/pull/1' } as unknown as PRMetadata;
const fromDescription = { surface: 'description', authorLogin: 'author', sourceUrl: pr.url } as const;
const fromComment = { surface: 'comment', authorLogin: 'reviewer', sourceUrl: `${pr.url}#c1`, createdAt: '2026-12-01T00:00:00Z', refId: 'c1' } as const;
const asset = (id: string) => `https://github.com/user-attachments/assets/${id}`;

const artifacts: readonly PRArtifact[] = [
  { id: 'after', kind: 'image', name: 'After', url: asset('after'), sourceMarkdown: '', provenance: fromDescription },
  { id: 'spec', kind: 'markdown', name: 'spec.md', url: 'https://github.com/o/r/blob/h/spec.md', sourceMarkdown: '', provenance: fromDescription },
  { id: 'reply-shot', kind: 'image', name: 'Reply shot', url: asset('reply'), sourceMarkdown: '', provenance: fromComment },
  { id: 'demo', kind: 'video', name: 'Demo', url: asset('demo'), sourceMarkdown: '', provenance: fromDescription },
];

let root: Root | null = null;
let host: HTMLElement | null = null;

afterEach(async () => {
  if (root !== null) {
    await act(async () => root?.unmount());
    root = null;
  }
  host?.remove();
  host = null;
});

async function mount(node: React.ReactNode): Promise<HTMLElement> {
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => {
    root = createRoot(host!);
    root.render(node);
  });
  return host;
}

describe.skipIf(!hasDom)('the guide overview shows the pull request description\'s screenshots', () => {
  test('only the description\'s pictures and videos, in its order', async () => {
    const el = await mount(<GuideOverviewMedia artifacts={artifacts} pr={pr} onOpen={() => {}} />);
    const tiles = [...el.querySelectorAll<HTMLElement>('[data-overview-media]')].map((t) => t.dataset.overviewMedia);
    // A document stays in the Artifacts panel; a comment's screenshot stays with its comment.
    expect(tiles).toEqual(['after', 'demo']);
  });

  test('a click opens that one in the Artifacts panel', async () => {
    const opened: string[] = [];
    const el = await mount(<GuideOverviewMedia artifacts={artifacts} pr={pr} onOpen={(id) => opened.push(id)} />);
    await act(async () => el.querySelector<HTMLButtonElement>('[data-overview-media="demo"]')!.click());
    expect(opened).toEqual(['demo']);
  });

  test('a description without screenshots draws nothing', async () => {
    const el = await mount(<GuideOverviewMedia artifacts={artifacts.filter((a) => a.provenance.surface !== 'description' || a.kind === 'markdown')} pr={pr} onOpen={() => {}} />);
    expect(el.querySelector('[data-guide-overview-media]')).toBeNull();
  });
});
