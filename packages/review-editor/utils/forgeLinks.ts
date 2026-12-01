import type { CodeAnnotation } from '@plannotator/ui/types';
import type { PRReviewThread } from '@plannotator/shared/pr-types';
import { isNoteAnnotation, noteWording, type NoteStatus, type NoteWording } from '@plannotator/ui/utils/noteAnnotations';
import type { PendingForgeComment } from '../components/guide/forgeComments';

/**
 * One idea, one item. An agent's note becomes the reviewer's comment, which goes into their pending review on the
 * forge and is then posted there as a review thread. The same words would otherwise show two or three times; these
 * links say which items are one, so the code, the guide and the sidebar each draw the furthest along of them, with
 * where it stands and who worded it.
 */
export interface ForgeLinks {
  /** The reviewer's comment (by id) → the forge thread it became. */
  threadByComment: ReadonlyMap<string, PRReviewThread>;
  /** A forge thread (by id) → the reviewer's comment it came from. */
  commentByThread: ReadonlyMap<string, CodeAnnotation>;
  /** The reviewer's comment (by id) → the comment of theirs pending on the forge that is it. */
  pendingByComment: ReadonlyMap<string, PendingForgeComment>;
  /** Pending forge comments one of the reviewer's comments (or notes) already stands for. */
  claimedPending: ReadonlySet<PendingForgeComment>;
  /** A note (by id) → the forge thread that starts with its very words, with no comment of the reviewer's between. */
  threadByNote: ReadonlyMap<string, PRReviewThread>;
  /** A forge thread (by id) → the note whose words it starts with. */
  noteByThread: ReadonlyMap<string, CodeAnnotation>;
  /** A note (by id) → the reviewer's pending forge comment with its very words. */
  pendingByNote: ReadonlyMap<string, PendingForgeComment>;
}

export const NO_FORGE_LINKS: ForgeLinks = {
  threadByComment: new Map(),
  commentByThread: new Map(),
  pendingByComment: new Map(),
  claimedPending: new Set(),
  threadByNote: new Map(),
  noteByThread: new Map(),
  pendingByNote: new Map(),
};

const words = (text: string | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();

/** The comment a thread starts with is this comment: same file, same words. On several, the nearest line wins. */
export function linkForgeComments(
  annotations: readonly CodeAnnotation[],
  threads: readonly PRReviewThread[] | null | undefined,
  pending: readonly PendingForgeComment[] | null | undefined,
): ForgeLinks {
  const threadByComment = new Map<string, PRReviewThread>();
  const commentByThread = new Map<string, CodeAnnotation>();
  const pendingByComment = new Map<string, PendingForgeComment>();
  const claimedPending = new Set<PendingForgeComment>();
  const comments = annotations.filter((a) => !isNoteAnnotation(a) && (a.scope ?? 'line') !== 'general' && words(a.text));
  for (const comment of comments) {
    const text = words(comment.text);
    const candidates = (threads ?? []).filter(
      (t) => t.path === comment.filePath && !commentByThread.has(t.id) && words(t.comments[0]?.body) === text,
    );
    const thread = candidates.sort((a, b) => Math.abs((a.line ?? 0) - comment.lineStart) - Math.abs((b.line ?? 0) - comment.lineStart))[0];
    if (thread) {
      threadByComment.set(comment.id, thread);
      commentByThread.set(thread.id, comment);
    }
    const mine = (pending ?? []).find((p) => !claimedPending.has(p) && p.path === comment.filePath && words(p.body) === text);
    if (mine) {
      pendingByComment.set(comment.id, mine);
      claimedPending.add(mine);
    }
  }
  // A note posted in its own words (no comment of the reviewer's in this session in between): the thread or pending
  // comment that starts with exactly those words, in the note's file.
  const threadByNote = new Map<string, PRReviewThread>();
  const noteByThread = new Map<string, CodeAnnotation>();
  const pendingByNote = new Map<string, PendingForgeComment>();
  const madeOf = new Set(comments.map((c) => c.fromNote?.id).filter((id): id is string => !!id));
  for (const note of annotations.filter((a) => isNoteAnnotation(a) && !madeOf.has(a.id) && words(a.text))) {
    const text = words(note.text);
    const thread = (threads ?? [])
      .filter((t) => t.path === note.filePath && !commentByThread.has(t.id) && !noteByThread.has(t.id) && words(t.comments[0]?.body) === text)
      .sort((a, b) => Math.abs((a.line ?? 0) - note.lineStart) - Math.abs((b.line ?? 0) - note.lineStart))[0];
    if (thread) {
      threadByNote.set(note.id, thread);
      noteByThread.set(thread.id, note);
    }
    const mine = (pending ?? []).find((p) => !claimedPending.has(p) && p.path === note.filePath && words(p.body) === text);
    if (mine) {
      pendingByNote.set(note.id, mine);
      claimedPending.add(mine);
    }
  }
  return { threadByComment, commentByThread, pendingByComment, claimedPending, threadByNote, noteByThread, pendingByNote };
}

/** Where a comment stands on the forge: in the reviewer's pending review, or posted for everyone. */
export function forgeStateOf(commentId: string, links: ForgeLinks, pendingThreadIds?: ReadonlySet<string>): 'pending' | 'posted' | undefined {
  if (links.pendingByComment.has(commentId)) return 'pending';
  const thread = links.threadByComment.get(commentId);
  if (!thread) return undefined;
  return pendingThreadIds?.has(thread.id) ? 'pending' : 'posted';
}

/**
 * The notes' statuses with where each one's comment stands on the forge, and a status for each note posted there in
 * its own words (its commentId is the thread's, `forge:<id>`, which no comment of this session has).
 */
export function withForgeStates(
  statuses: ReadonlyMap<string, NoteStatus>,
  links: ForgeLinks,
  pendingThreadIds?: ReadonlySet<string>,
): Map<string, NoteStatus> {
  const out = new Map<string, NoteStatus>();
  for (const [noteId, status] of statuses) {
    const onForge = forgeStateOf(status.commentId, links, pendingThreadIds);
    out.set(noteId, onForge ? { ...status, onForge } : status);
  }
  for (const [noteId, thread] of links.threadByNote) {
    if (out.has(noteId)) continue;
    const onForge = pendingThreadIds?.has(thread.id) ? 'pending' : 'posted';
    out.set(noteId, { state: onForge === 'posted' ? 'posted' : 'in-review', commentId: `forge:${thread.id}`, wording: 'as-note', onForge });
  }
  for (const noteId of links.pendingByNote.keys()) {
    if (out.has(noteId)) continue;
    out.set(noteId, { state: 'in-review', commentId: `forge:pending:${noteId}`, wording: 'as-note', onForge: 'pending' });
  }
  return out;
}

/** What a forge thread came from, for its card: the note's kind, who worded it, and whether it is still pending. */
export interface ForgeThreadOrigin {
  kind?: string;
  fromNote: boolean;
  wording: NoteWording | null;
  pending: boolean;
}

export function threadOrigin(thread: PRReviewThread, links: ForgeLinks, pendingThreadIds?: ReadonlySet<string>): ForgeThreadOrigin | undefined {
  const comment = links.commentByThread.get(thread.id);
  if (!comment) {
    const note = links.noteByThread.get(thread.id);
    if (note) return { ...(note.kind ? { kind: note.kind } : {}), fromNote: true, wording: 'as-note', pending: !!pendingThreadIds?.has(thread.id) };
    return pendingThreadIds?.has(thread.id) ? { fromNote: false, wording: null, pending: true } : undefined;
  }
  return {
    ...(comment.fromNote?.kind ? { kind: comment.fromNote.kind } : {}),
    fromNote: !!comment.fromNote,
    wording: noteWording(comment),
    pending: !!pendingThreadIds?.has(thread.id) || links.pendingByComment.has(comment.id),
  };
}
