import { describe, expect, test } from 'bun:test';
import { classifyCodeSpan, fileRefOf, prUrlFor, splitTextLinks, summarizeDefinitions, symbolLinkStep, symbolOfCodeSpan, textLinkRequestOrigin } from './textLinks';

const files = ['src/auth/refresh.ts', 'src/api/client.ts', 'README.md', 'lib/client.ts'];

describe('which code spans are symbols', () => {
  test('code-shaped names link: a capital, an underscore, a digit, a member path or a call', () => {
    expect(symbolOfCodeSpan('costBasis')).toBe('costBasis');
    expect(symbolOfCodeSpan('TenantScope')).toBe('TenantScope');
    expect(symbolOfCodeSpan('getAwardOriginalValues')).toBe('getAwardOriginalValues');
    expect(symbolOfCodeSpan('origin.value')).toBe('value');
    expect(symbolOfCodeSpan('loadStandard()')).toBe('loadStandard');
    expect(symbolOfCodeSpan('MAX_RETRY')).toBe('MAX_RETRY');
    expect(symbolOfCodeSpan('v2')).toBe('v2');
    expect(symbolOfCodeSpan('refresh()')).toBe('refresh');
  });

  test('a lower-case word of four letters or more links unless it is a common word', () => {
    expect(symbolOfCodeSpan('debounce')).toBe('debounce');
    for (const word of ['in', 'out', 'move', 'value', 'convert', 'data', 'item']) expect(symbolOfCodeSpan(word)).toBeNull();
  });

  test('anything with spaces, operators, arguments or literals is not', () => {
    for (const text of ['a + b', 'foo(bar)', 'x => x', 'const x', ' foo', 'a.b-c', '"str"', '42', 'null', 'true', 'x', 'foo.', '--flag', 'obj.null']) {
      expect(symbolOfCodeSpan(text)).toBeNull();
    }
  });
});

describe('which code spans name a review file', () => {
  test('an exact path, with a line or a range, or a name only one review file ends with', () => {
    expect(fileRefOf('src/auth/refresh.ts', files)).toEqual({ path: 'src/auth/refresh.ts' });
    expect(fileRefOf('src/auth/refresh.ts:42', files)).toEqual({ path: 'src/auth/refresh.ts', line: 42 });
    expect(fileRefOf('refresh.ts:10-20', files)).toEqual({ path: 'src/auth/refresh.ts', line: 10 });
    expect(fileRefOf('refresh.ts#L7', files)).toEqual({ path: 'src/auth/refresh.ts', line: 7 });
    expect(fileRefOf('README.md', files)).toEqual({ path: 'README.md' });
  });

  test('a name two files end with, or no review file, is no file', () => {
    expect(fileRefOf('client.ts', files)).toBeNull();
    expect(fileRefOf('src/other.ts', files)).toBeNull();
  });

  test('a file wins over reading it as a symbol', () => {
    expect(classifyCodeSpan('README.md', files)).toEqual({ kind: 'file', path: 'README.md' });
    expect(classifyCodeSpan('Client.refresh', files)).toEqual({ kind: 'symbol', symbol: 'refresh' });
    expect(classifyCodeSpan('value', files)).toBeNull();
    expect(classifyCodeSpan('a && b', files)).toBeNull();
  });
});

describe('refs in plain words', () => {
  test('#1234 PR refs and review files, the rest as text', () => {
    expect(splitTextLinks('Follows #12 and edits src/api/client.ts:9, see refresh.ts:4.', files)).toEqual([
      { kind: 'text', text: 'Follows ' },
      { kind: 'pr', text: '#12', number: 12 },
      { kind: 'text', text: ' and edits ' },
      { kind: 'file', text: 'src/api/client.ts:9', path: 'src/api/client.ts', line: 9 },
      { kind: 'text', text: ', see ' },
      { kind: 'file', text: 'refresh.ts:4', path: 'src/auth/refresh.ts', line: 4 },
      { kind: 'text', text: '.' },
    ]);
  });

  test('a colour, an anchor, a word with # inside, or a path not in the review stay text', () => {
    for (const text of ['color #fff', 'see page#12', 'a&#12;', 'docs/other.ts:3', 'version 1.2.3']) {
      expect(splitTextLinks(text, files)).toEqual([{ kind: 'text', text }]);
    }
  });
});

describe('a PR ref\'s page', () => {
  test('on the current PR\'s platform', () => {
    expect(prUrlFor('https://github.com/acme/w/pull/7', 12)).toBe('https://github.com/acme/w/pull/12');
    expect(prUrlFor('https://gitlab.com/g/p/-/merge_requests/7/diffs', 12)).toBe('https://gitlab.com/g/p/-/merge_requests/12');
    expect(prUrlFor('https://bitbucket.org/w/r/pull-requests/7', 12)).toBe('https://bitbucket.org/w/r/pull-requests/12');
    expect(prUrlFor(undefined, 12)).toBeUndefined();
  });
});

describe('a symbol link\'s click', () => {
  const inDiff = (path: string, line: number) => path === 'src/auth/refresh.ts' && line < 50;
  test('one definition in the diff jumps there in the diff', () => {
    const step = symbolLinkStep([{ filePath: 'src/auth/refresh.ts', line: 10 }, { filePath: 'src/auth/refresh.ts', line: 10 }], inDiff);
    expect(step).toEqual({ kind: 'jump', to: { filePath: 'src/auth/refresh.ts', line: 10 }, inDiff: true });
  });
  test('one definition elsewhere jumps to its file', () => {
    expect(symbolLinkStep([{ filePath: 'lib/x.ts', line: 3 }], inDiff)).toEqual({ kind: 'jump', to: { filePath: 'lib/x.ts', line: 3 }, inDiff: false });
  });
  test('several (or none) open the references panel', () => {
    expect(symbolLinkStep([{ filePath: 'a.ts', line: 1 }, { filePath: 'b.ts', line: 1 }], inDiff)).toEqual({ kind: 'references' });
    expect(symbolLinkStep([], inDiff)).toEqual({ kind: 'references' });
  });
  test('the lookup\'s summary styles the link: in the diff or elsewhere', () => {
    expect(summarizeDefinitions([{ filePath: 'src/auth/refresh.ts', line: 10 }], inDiff)).toEqual({ count: 1, inDiff: true });
    expect(summarizeDefinitions([{ filePath: 'lib/x.ts', line: 3 }, { filePath: 'lib/y.ts', line: 3 }], inDiff)).toEqual({ count: 2, inDiff: false });
  });
});

describe('where a text link\'s lookup starts', () => {
  test('the file the words are about: a chapter\'s first file, a note\'s file and line', () => {
    expect(textLinkRequestOrigin({ filePath: 'src/api/client.ts' }, files)).toEqual({ filePath: 'src/api/client.ts', line: 1 });
    expect(textLinkRequestOrigin({ filePath: 'src/auth/refresh.ts', line: 42 }, files)).toEqual({ filePath: 'src/auth/refresh.ts', line: 42 });
  });
  test('with none (the PR description), the review\'s first changed file', () => {
    expect(textLinkRequestOrigin(null, files)).toEqual({ filePath: 'src/auth/refresh.ts', line: 1 });
    expect(textLinkRequestOrigin(undefined, [])).toBeNull();
  });
});
