import type { PRReviewThread } from '@plannotator/shared/pr-types';

/**
 * Which comments the right panel lists: all of them; the open ones (unresolved threads and the reviewer's own,
 * unsent or pending); the reviewer's (their comments, threads they started or answered, their pending ones); or only
 * what waits in their pending review.
 */
export type CommentFilter = 'all' | 'open' | 'mine' | 'pending';

export const COMMENT_FILTERS: readonly { id: CommentFilter; label: string; title: string }[] = [
  { id: 'all', label: 'All', title: 'Every comment' },
  { id: 'open', label: 'Open', title: 'Unresolved threads and your own comments' },
  { id: 'mine', label: 'Mine', title: 'Your comments, and threads you started or answered' },
  { id: 'pending', label: 'Pending', title: 'Your comments not submitted yet' },
];

export interface CommentFilterState {
  filter: CommentFilter;
  hideResolved: boolean;
  /** The reviewer's login on the forge, when known. */
  me?: string | null;
}

const sameLogin = (a: string, b?: string | null) => !!b && a.replace(/\[bot\]$/i, '').toLowerCase() === b.toLowerCase();

/** Whether a forge thread is listed. `own`: it is one of the reviewer's comments; `pending`: it waits in their pending review. */
export function keepThread(thread: Pick<PRReviewThread, 'isResolved' | 'comments'>, flags: { own: boolean; pending: boolean }, state: CommentFilterState): boolean {
  if (state.hideResolved && thread.isResolved) return false;
  switch (state.filter) {
    case 'all':
      return true;
    case 'open':
      return !thread.isResolved;
    case 'mine':
      return flags.own || flags.pending || thread.comments.some((c) => sameLogin(c.author, state.me));
    case 'pending':
      return flags.pending;
  }
}

/** Whether one of the PR's general comments or reviews is listed: it cannot be resolved or pending, so only All and Mine show it. */
export function keepEntry(entry: { author: string }, state: CommentFilterState): boolean {
  if (state.filter === 'all') return true;
  if (state.filter === 'mine') return sameLogin(entry.author, state.me);
  return false;
}
