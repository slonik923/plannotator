/**
 * Fenced code in a PR comment, as MarkdownBody draws it: a ```suggestion block as the change it proposes (the lines
 * the comment is on, removed; the suggestion, added), and any other fence as code in its language.
 *
 * DOM-gated (DOM_TESTS=1, listed in tests/dom-test-list.txt).
 */
import { afterEach, describe, expect, test } from 'bun:test';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MarkdownBody } from './MarkdownBody';

const hasDom = typeof document !== 'undefined';

describe.if(hasDom)('MarkdownBody fenced code (DOM)', () => {
  let roots: Root[] = [];
  let hosts: HTMLElement[] = [];
  afterEach(() => {
    for (const root of roots) act(() => root.unmount());
    for (const host of hosts) host.remove();
    roots = [];
    hosts = [];
  });
  const render = (node: React.ReactElement) => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    act(() => root.render(node));
    roots.push(root);
    hosts.push(host);
    return host;
  };

  test('a suggestion is drawn as a diff against the lines the comment is on', () => {
    const host = render(<MarkdownBody markdown={'Try:\n```suggestion\nconst b = 4;\n```'} code={{ filePath: 'a.ts', original: 'const b = 3;' }} />);
    const removed = [...host.querySelectorAll('.suggestion-diff-line.removed')].map((el) => el.textContent);
    const added = [...host.querySelectorAll('.suggestion-diff-line.added')].map((el) => el.textContent);
    expect(removed).toEqual(['−const b = 3;']);
    expect(added).toEqual(['+const b = 4;']);
  });

  test('a suggestion with nothing to compare shows the suggested code alone', () => {
    const host = render(<MarkdownBody markdown={'```suggestion\nconst b = 4;\n```'} />);
    expect(host.querySelector('.suggestion-block')).not.toBeNull();
    expect(host.querySelector('.suggestion-diff')).toBeNull();
    expect(host.querySelector('.suggestion-block-code')?.textContent).toBe('const b = 4;');
  });

  test('other fences keep their text and say their language', () => {
    const host = render(<MarkdownBody markdown={'```ts\nconst a = 1;\n```'} />);
    const pre = host.querySelector('pre[data-md-code]');
    expect(pre?.getAttribute('data-md-code')).toBe('ts');
    expect(pre?.textContent).toContain('const a = 1;');
  });
});
