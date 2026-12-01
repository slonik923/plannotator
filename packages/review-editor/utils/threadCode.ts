import type { PRReviewThread } from '@plannotator/shared/pr-types';
import type { MarkdownCodeContext } from '../components/MarkdownBody';

/**
 * The lines a review thread is on, as the forge's diff hunk shows them: the hunk ends at the thread's last line, so
 * its last lines on the thread's side are the code a ```suggestion in the thread would replace. Undefined when the
 * forge sent no hunk.
 */
export function threadOriginalCode(thread: Pick<PRReviewThread, 'line' | 'startLine' | 'diffSide' | 'comments'>): string | undefined {
  const hunk = thread.comments[0]?.diffHunk;
  if (!hunk) return undefined;
  const skip = thread.diffSide === 'LEFT' ? '+' : '-';
  const lines = hunk
    .split('\n')
    .filter((line) => !line.startsWith('@@') && !line.startsWith('\\') && !line.startsWith(skip));
  if (lines.length === 0) return undefined;
  const count = thread.line != null && thread.startLine != null && thread.startLine <= thread.line ? thread.line - thread.startLine + 1 : 1;
  return lines.slice(-count).map((line) => line.slice(1)).join('\n');
}

/** What a thread's comments need to draw their code: its file's language, and the lines a suggestion replaces. */
export function threadCodeContext(thread: PRReviewThread): MarkdownCodeContext {
  return { filePath: thread.path, original: threadOriginalCode(thread) };
}
