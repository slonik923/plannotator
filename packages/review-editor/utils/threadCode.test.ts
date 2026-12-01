import { describe, expect, test } from 'bun:test';
import { threadOriginalCode } from './threadCode';

const hunk = ['@@ -10,4 +10,5 @@ function f() {', ' const a = 1;', '-const b = 2;', '+const b = 3;', '+const c = 4;', ' return a;'].join('\n');
const comment = (diffHunk?: string) => ({ id: 'c', author: 'a', body: '', createdAt: '', url: '', diffHunk });

describe('threadOriginalCode', () => {
  test('the thread’s line is the hunk’s last line on its side', () => {
    expect(threadOriginalCode({ line: 13, startLine: null, diffSide: 'RIGHT', comments: [comment(hunk)] })).toBe('return a;');
  });

  test('a range takes as many lines as it spans, skipping the other side', () => {
    expect(threadOriginalCode({ line: 13, startLine: 11, diffSide: 'RIGHT', comments: [comment(hunk)] })).toBe('const b = 3;\nconst c = 4;\nreturn a;');
    expect(threadOriginalCode({ line: 12, startLine: 11, diffSide: 'LEFT', comments: [comment(hunk)] })).toBe('const b = 2;\nreturn a;');
  });

  test('no hunk, no original', () => {
    expect(threadOriginalCode({ line: 3, startLine: null, diffSide: 'RIGHT', comments: [comment()] })).toBeUndefined();
  });
});
