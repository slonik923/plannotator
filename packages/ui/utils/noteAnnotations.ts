import type { CodeAnnotation, KnownNoteKind } from '../types';

/**
 * Notes (`type: 'note'`) are agent-written reading aids for the reviewer, not
 * review comments: they are shown with their `kind`, can be hidden, and are
 * never posted to a forge or sent back to the agent as feedback.
 */
export function isNoteAnnotation(annotation: Pick<CodeAnnotation, 'type'>): boolean {
  return annotation.type === 'note';
}

/**
 * The two groups the reviewer shows or hides at once: "Used by" notes
 * (`kind: 'used-by'`) and every other note.
 */
export type NoteGroup = 'notes' | 'used-by';

export function noteGroup(annotation: Pick<CodeAnnotation, 'kind'>): NoteGroup {
  return annotation.kind?.trim() === 'used-by' ? 'used-by' : 'notes';
}

export interface HiddenNoteGroups {
  notes: boolean;
  usedBy: boolean;
}

/** Whether a note's group is hidden. */
export function isGroupHidden(annotation: Pick<CodeAnnotation, 'kind'>, hidden: HiddenNoteGroups): boolean {
  return noteGroup(annotation) === 'used-by' ? hidden.usedBy : hidden.notes;
}

const NO_IDS: ReadonlySet<string> = new Set();

/**
 * Drops the notes of each hidden group, except those the reviewer showed one
 * by one under it (`shownIds`); returns the same array when nothing drops.
 * For the lists (sidebar, file-tree counts): the diff keeps every note and
 * draws a hidden one as its gutter dot (`isNoteHidden`).
 */
export function filterHiddenNotes<T extends Pick<CodeAnnotation, 'id' | 'type' | 'kind'>>(
  annotations: T[],
  hidden: HiddenNoteGroups,
  shownIds: ReadonlySet<string> = NO_IDS,
): T[] {
  if (!hidden.notes && !hidden.usedBy) return annotations;
  const drops = (a: T) => isNoteAnnotation(a) && isGroupHidden(a, hidden) && !shownIds.has(a.id);
  if (!annotations.some(drops)) return annotations;
  return annotations.filter((a) => !drops(a));
}

/** Drops every note: the set that is posted or sent as feedback. */
export function withoutNotes<T extends Pick<CodeAnnotation, 'type' | 'kind'>>(annotations: T[]): T[] {
  return annotations.some(isNoteAnnotation) ? annotations.filter((a) => !isNoteAnnotation(a)) : annotations;
}

export interface NoteVisibility {
  groups: HiddenNoteGroups;
  /** Notes hidden one by one (a note's ×). */
  hiddenIds: ReadonlySet<string>;
  /** Notes shown one by one under a hidden group (a click on the note's gutter dot). */
  shownIds: ReadonlySet<string>;
}

/**
 * Whether a note is hidden in the diff (drawn as its gutter dot, not its
 * card): hidden one by one, or its group is hidden and the reviewer did not
 * show this one.
 */
export function isNoteHidden(annotation: Pick<CodeAnnotation, 'id' | 'type' | 'kind'>, visibility: NoteVisibility): boolean {
  if (!isNoteAnnotation(annotation)) return false;
  if (visibility.hiddenIds.has(annotation.id)) return true;
  return isGroupHidden(annotation, visibility.groups) && !visibility.shownIds.has(annotation.id);
}

/**
 * A comment made from a note that still needs the agent's wording: its body
 * is empty, or it carries a "Note for Claude" not yet applied. Never posted
 * as it is; sent to the agent with the note and the instruction instead.
 */
export function isAwaitingWording(
  annotation: Pick<CodeAnnotation, 'type' | 'fromNote' | 'text' | 'forClaude'>
): boolean {
  if (isNoteAnnotation(annotation) || !annotation.fromNote) return false;
  return !annotation.text?.trim() || !!annotation.forClaude?.trim();
}

export const KNOWN_NOTE_KINDS: readonly KnownNoteKind[] = [
  'check',
  'risk',
  'question',
  'why',
  'reuse',
  'used-by',
];

const KIND_LABELS: Record<KnownNoteKind, string> = {
  check: 'Check',
  risk: 'Risk',
  question: 'Question',
  why: 'Why',
  reuse: 'Reuse',
  'used-by': 'Used by',
};

/** Label shown for a note with no kind. */
export const UNKINDED_NOTE_LABEL = 'Note';

export function isKnownNoteKind(kind: string | undefined): kind is KnownNoteKind {
  return !!kind && Object.hasOwn(KIND_LABELS, kind);
}

/**
 * The words a kind is shown with: a known kind's own label, any other kind
 * with its first letter capitalised and dashes as spaces.
 */
export function noteKindLabel(kind: string | undefined): string {
  const trimmed = kind?.trim();
  if (!trimmed) return UNKINDED_NOTE_LABEL;
  if (isKnownNoteKind(trimmed)) return KIND_LABELS[trimmed];
  const spaced = trimmed.replace(/-+/g, ' ').replace(/\s+/g, ' ').trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

/**
 * The CSS colour token of a kind (`--note-<kind>`, defined for light and
 * dark in theme.css); `--note-other` for any other kind.
 */
export function noteKindColorVar(kind: string | undefined): string {
  const trimmed = kind?.trim();
  return `var(--note-${isKnownNoteKind(trimmed) ? trimmed : 'other'})`;
}

/**
 * Where a note stands once the reviewer made a comment of it: "in-review"
 * while that comment waits to be posted, "waiting" while it carries a note
 * for Claude, "posted" once it went out in a review posted to the PR platform
 * (`postedAt`; the session stays open after posting).
 */
/** Who gave a comment made from a note its words: the note's own words, the reviewer, or the agent asked to. */
export type NoteWording = 'as-note' | 'you' | 'claude';

export type NoteStatus = {
  state: 'in-review' | 'waiting' | 'posted';
  commentId: string;
  /** Absent while the agent's wording is awaited. */
  wording?: NoteWording;
  /** Where the comment stands on the forge, once known there: in the reviewer's pending review, or posted. */
  onForge?: 'pending' | 'posted';
};

const sameWords = (a: string | undefined, b: string | undefined) => (a ?? '').replace(/\s+/g, ' ').trim() === (b ?? '').replace(/\s+/g, ' ').trim();

/** Who worded a comment made from a note; null for a comment not made from one, or one still waiting for the agent. */
export function noteWording(comment: Pick<CodeAnnotation, 'type' | 'fromNote' | 'text' | 'forClaude' | 'source'>): NoteWording | null {
  if (!comment.fromNote || isAwaitingWording(comment)) return null;
  if (comment.source) return 'claude';
  return sameWords(comment.text, comment.fromNote.text) ? 'as-note' : 'you';
}

export const NOTE_WORDING_LABEL: Record<NoteWording, string> = {
  'as-note': 'same words',
  you: 'rephrased by you',
  claude: 'rephrased by Claude',
};

/** A note's status in words: where its comment is, and who worded it ("Pending on GitHub · rephrased by Claude"). */
export function noteStatusLabel(status: NoteStatus, forge = 'GitHub'): string {
  const where = status.onForge === 'posted' || status.state === 'posted'
    ? 'Posted'
    : status.onForge === 'pending'
      ? `Pending on ${forge}`
      : NOTE_STATUS_LABEL[status.state];
  return status.wording && status.state !== 'waiting' ? `${where} · ${NOTE_WORDING_LABEL[status.wording]}` : where;
}

type StatusFields = Pick<
  CodeAnnotation,
  'id' | 'type' | 'filePath' | 'lineStart' | 'lineEnd' | 'side' | 'text' | 'fromNote' | 'forClaude' | 'postedAt' | 'source' | 'kind'
>;

/**
 * Each note's status, from the comments made of it: a comment whose
 * `fromNote.id` is the note's id, or else a plain comment on the same file,
 * lines and side whose trimmed text equals the note's.
 */
export function noteStatuses<T extends StatusFields>(annotations: readonly T[]): Map<string, NoteStatus> {
  const statuses = new Map<string, NoteStatus>();
  const notes = annotations.filter(isNoteAnnotation);
  if (notes.length === 0) return statuses;
  const comments = annotations.filter((a) => !isNoteAnnotation(a));
  const status = (comment: T, note: T): NoteStatus => {
    const wording = comment.fromNote ? noteWording(comment) : sameWords(comment.text, note.text) ? 'as-note' : 'you';
    return {
      state: comment.postedAt ? 'posted' : comment.forClaude?.trim() ? 'waiting' : 'in-review',
      commentId: comment.id,
      ...(wording ? { wording } : {}),
    };
  };
  for (const note of notes) {
    const linked = comments.find((c) => c.fromNote?.id === note.id);
    const noteText = note.text?.trim();
    const same = linked ?? (noteText
      ? comments.find((c) =>
        c.filePath === note.filePath && c.lineStart === note.lineStart && c.lineEnd === note.lineEnd &&
        c.side === note.side && c.text?.trim() === noteText)
      : undefined);
    if (same) statuses.set(note.id, status(same, note));
  }
  return statuses;
}

export const NOTE_STATUS_LABEL: Record<NoteStatus['state'], string> = {
  'in-review': 'In review',
  waiting: 'Waiting for Claude',
  posted: 'Posted',
};

/**
 * Puts each comment made from a note (`fromNote.id`) directly after that note,
 * so on a line the comment reads under the note it came from. Everything else
 * keeps its order; a comment whose note is not in the list stays where it is.
 */
export function orderCommentsAfterNotes<T extends Pick<CodeAnnotation, 'id' | 'type' | 'fromNote'>>(annotations: T[]): T[] {
  const noteIds = new Set(annotations.filter(isNoteAnnotation).map((a) => a.id));
  const linked = new Map<string, T[]>();
  for (const a of annotations) {
    const noteId = !isNoteAnnotation(a) ? a.fromNote?.id : undefined;
    if (noteId && noteIds.has(noteId)) {
      const list = linked.get(noteId);
      if (list) list.push(a);
      else linked.set(noteId, [a]);
    }
  }
  if (linked.size === 0) return annotations;
  const out: T[] = [];
  for (const a of annotations) {
    const noteId = !isNoteAnnotation(a) ? a.fromNote?.id : undefined;
    if (noteId && noteIds.has(noteId)) continue;
    out.push(a);
    if (isNoteAnnotation(a)) out.push(...(linked.get(a.id) ?? []));
  }
  return out;
}

/**
 * The diff's copy of the annotations: every note stays, a hidden one (by
 * itself or by its group) flagged `noteCollapsed` so the view draws its gutter
 * dot (or a file note's pill) instead of its card.
 */
export function markHiddenNotes<T extends CodeAnnotation>(annotations: T[], visibility: NoteVisibility): T[] {
  return annotations.map((a) => (isNoteHidden(a, visibility) ? { ...a, noteCollapsed: true } : a));
}

export interface NoteIdState {
  hiddenIds: ReadonlySet<string>;
  shownIds: ReadonlySet<string>;
}

/** A note's × : hidden by itself (and no longer shown on its own). */
export function withNoteHidden(state: NoteIdState, id: string): NoteIdState {
  const shownIds = state.shownIds.has(id) ? new Set([...state.shownIds].filter((x) => x !== id)) : state.shownIds;
  const hiddenIds = state.hiddenIds.has(id) ? state.hiddenIds : new Set([...state.hiddenIds, id]);
  return hiddenIds === state.hiddenIds && shownIds === state.shownIds ? state : { hiddenIds, shownIds };
}

/**
 * Show one note (a click on its gutter dot, or going to it): no longer hidden
 * by itself, and, under a hidden group, shown on its own.
 */
export function withNoteShown(
  state: NoteIdState,
  note: Pick<CodeAnnotation, 'id' | 'type' | 'kind'>,
  groups: HiddenNoteGroups,
): NoteIdState {
  const id = note.id;
  const hiddenIds = state.hiddenIds.has(id) ? new Set([...state.hiddenIds].filter((x) => x !== id)) : state.hiddenIds;
  const showOnItsOwn = isNoteAnnotation(note) && isGroupHidden(note, groups) && !state.shownIds.has(id);
  const shownIds = showOnItsOwn ? new Set([...state.shownIds, id]) : state.shownIds;
  return hiddenIds === state.hiddenIds && shownIds === state.shownIds ? state : { hiddenIds, shownIds };
}
