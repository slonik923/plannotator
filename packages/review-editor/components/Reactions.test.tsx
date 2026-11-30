/** Reactions on PR comments show as small emoji counts, read only (DOM_TESTS=1). */
import { afterEach, describe, expect, test } from 'bun:test';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Reactions } from './Reactions';

const hasDom = typeof document !== 'undefined';
let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(async () => {
  if (root) await act(async () => root?.unmount());
  root = null;
  host?.remove();
  host = null;
});

describe.skipIf(!hasDom)('reaction counts', () => {
  test('each reaction with givers as its emoji and count; unknown or empty ones are left out', async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => root!.render(<Reactions reactions={[{ content: 'THUMBS_UP', count: 3 }, { content: 'ROCKET', count: 1 }, { content: 'NEW_KIND', count: 2 }, { content: 'HEART', count: 0 }]} />));
    expect([...host.querySelectorAll('[data-reaction]')].map((el) => el.textContent)).toEqual(['👍3', '🚀1']);
    expect(host.querySelector('button')).toBeNull();
  });

  test('nothing for a comment without reactions', async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => root!.render(<Reactions reactions={[]} />));
    expect(host.querySelector('[data-reactions]')).toBeNull();
  });
});
