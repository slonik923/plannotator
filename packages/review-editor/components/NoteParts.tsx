import React from 'react';
import { ClampedCommentBody } from './ClampedCommentBody';
import { renderInlineMarkdown } from '../utils/renderInlineMarkdown';
import { NoteKindDot, noteKindColor } from '@plannotator/ui/components/NoteKindBadge';
import { NOTE_WORDING_LABEL, noteKindLabel, noteStatusLabel, type NoteStatus, type NoteWording } from '@plannotator/ui/utils/noteAnnotations';

function firstLine(text: string | undefined): string {
  return (text ?? '').trim().split('\n', 1)[0] ?? '';
}

/** "From Risk: <note>" — the note a comment comes from, in the note kind's colour. */
export const NoteOrigin: React.FC<{ kind?: string; text?: string; className?: string }> = ({ kind, text, className = '' }) => (
  <div data-note-origin="" className={`flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground ${className}`}>
    <NoteKindDot kind={kind} />
    <span className="flex-none font-medium" style={{ color: noteKindColor(kind) }}>From {noteKindLabel(kind)}</span>
    {text && <span className="min-w-0 truncate">{`: ${firstLine(text)}`}</span>}
  </div>
);

/** What a comment made from a note shows above its body: where it came from, and the note for Claude. */
export const CommentFromNoteMeta: React.FC<{
  fromNote?: { kind?: string; text: string };
  forClaude?: string;
  waiting: boolean;
  /** Who worded the comment (noteWording): shown beside where it came from. */
  wording?: NoteWording | null;
  /** Where the comment stands on the forge. */
  forgeState?: 'pending' | 'posted';
  /** Ask the session's agent for this comment's wording now, the review staying open (absent: no live channel). */
  onAskClaude?: () => void;
}> = ({ fromNote, forClaude, waiting, onAskClaude, wording, forgeState }) => {
  if (!fromNote && !forgeState) return null;
  return (
    <div className="mb-1 flex flex-col gap-0.5" data-comment-from-note="">
      {(fromNote || forgeState) && (
        <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
          {fromNote && <NoteOrigin kind={fromNote.kind} />}
          {fromNote && wording && <span data-comment-wording={wording} className="text-xs text-muted-foreground">· {NOTE_WORDING_LABEL[wording]}</span>}
          {forgeState && <ForgeStateChip state={forgeState} />}
        </div>
      )}
      {forClaude && (
        <div data-for-claude="" className="text-xs text-muted-foreground">
          <span className="font-medium">For Claude:</span> {forClaude}
        </div>
      )}
      {waiting && (
        <div data-waiting-for-wording="" className="flex items-center gap-2 text-xs italic text-muted-foreground">
          <span>Waiting for Claude's wording: not posted until the agent answers.</span>
          {onAskClaude && (
            <button
              type="button"
              data-ask-claude=""
              onClick={(e) => { e.stopPropagation(); onAskClaude(); }}
              className="flex-none rounded px-1.5 py-0.5 not-italic text-[11px] text-primary hover:bg-primary/10"
            >
              Ask Claude
            </button>
          )}
        </div>
      )}
    </div>
  );
};

/** A note the reviewer hid one by one, drawn in its place as one compact line: click to show it. */
export const HiddenNoteMarker: React.FC<{ id: string; kind?: string; text?: string; onShow: (id: string) => void }> = ({ id, kind, text, onShow }) => (
  <button
    type="button"
    data-hidden-note={id}
    title="Hidden note: show it"
    aria-label={`Show hidden ${noteKindLabel(kind)} note`}
    onClick={(e) => { e.stopPropagation(); onShow(id); }}
    className="my-0.5 ml-1 inline-flex max-w-[calc(100%-0.5rem)] items-center gap-1.5 rounded-full border border-dashed border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
  >
    <NoteKindDot kind={kind} />
    <span className="flex-none font-medium" style={{ color: noteKindColor(kind) }}>{noteKindLabel(kind)}</span>
    <span className="min-w-0 truncate">{firstLine(text)}</span>
  </button>
);

/** A note's status once the reviewer made a comment of it; a click goes to that comment. */
export const NoteStatusChip: React.FC<{ status: NoteStatus; onReveal?: (id: string) => void }> = ({ status, onReveal }) => (
  <button
    type="button"
    data-note-status={status.onForge ?? status.state}
    disabled={!onReveal || status.commentId.startsWith('forge:')}
    title="Go to the comment"
    onClick={(e) => { e.stopPropagation(); onReveal?.(status.commentId); }}
    className={`flex-none rounded-full border px-1.5 py-px text-[10px] font-medium leading-tight ${
      status.state === 'waiting' ? 'border-dashed border-border text-muted-foreground'
        : status.state === 'posted' || status.onForge === 'posted' ? 'border-success/40 text-success'
          : status.onForge === 'pending' ? 'border-warning/60 text-warning'
            : 'border-primary/40 text-primary'
    } enabled:hover:bg-muted`}
  >
    {noteStatusLabel(status)}
  </button>
);

/** The top-right of a shown note: its status (if a comment was made of it) and × to hide it. Comment sits in the card's footer row (CommentActions). */
export const NoteCardActions: React.FC<{
  status?: NoteStatus;
  onRevealComment?: (id: string) => void;
  onHide?: () => void;
}> = ({ status, onRevealComment, onHide }) => {
  if (!status && !onHide) return null;
  return (
    <div className="flex flex-none items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
      {status && <NoteStatusChip status={status} onReveal={onRevealComment} />}
      {onHide && (
        <button type="button" data-note-hide="" aria-label="Hide this note" title="Hide this note" onClick={onHide} className="rounded px-1 py-0.5 text-xs leading-none text-muted-foreground hover:bg-muted hover:text-foreground">
          ×
        </button>
      )}
    </div>
  );
};

/**
 * A note's actions, floating over its bottom right: Comment and × to hide it. The bottom right is where a note's
 * text is thinnest (its last line rarely runs the full width), so they cover less of it than the top right did,
 * which sits over the first line. They show on hover, on focus inside the card, when the card is selected and on a
 * device with no hover, and take no room (the card carries Tailwind's `group`).
 */
export const NoteRowActions: React.FC<{ onComment: () => void; onHide?: () => void; selected?: boolean }> = ({ onComment, onHide, selected = false }) => (
  <div
    data-note-actions=""
    className={`absolute bottom-1 right-1.5 flex items-center gap-0.5 rounded bg-muted px-0.5 shadow-sm transition-opacity ${
      selected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100'
    }`}
    onClick={(e) => e.stopPropagation()}
  >
    <button
      type="button"
      data-note-comment=""
      onClick={(e) => { e.stopPropagation(); onComment(); }}
      className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] leading-none text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
      title="Comment"
    >
      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h8M8 14h5m-9 6l2.5-3H19a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v11.5" />
      </svg>
      Comment
    </button>
    {onHide && (
      <button type="button" data-note-hide="" aria-label="Hide this note" title="Hide this note" onClick={onHide} className="rounded px-1.5 py-0.5 text-sm leading-none text-muted-foreground hover:bg-background hover:text-foreground">
        ×
      </button>
    )}
  </div>
);

/**
 * An agent's note as a compact row: the kind in a narrow left column, the words beside it, its actions floating on
 * hover. The same for a note on a line (InlineAnnotation) and a note on a whole file (FileCommentBanner).
 */
export const CompactNoteRow: React.FC<{
  id: string;
  kind?: string;
  text?: string;
  postedAt?: number;
  status?: NoteStatus;
  selected: boolean;
  /** A note on a whole file says so beside its kind. */
  wholeFile?: boolean;
  onSelect: (id: string) => void;
  onComment: () => void;
  onHide?: () => void;
  onReveal?: (id: string) => void;
  /** More under the words (an agent's reasoning, a suggestion). */
  children?: React.ReactNode;
}> = ({ id, kind, text, postedAt, status, selected, wholeFile = false, onSelect, onComment, onHide, onReveal, children }) => (
  <div
    className={`review-comment is-note group${selected ? ' is-selected' : ''}`}
    style={{ '--kc': noteKindColor(kind) } as React.CSSProperties}
    data-annotation-id={id}
    data-annotation-type="note"
    data-note-scope={wholeFile ? 'file' : 'line'}
    onClick={() => onSelect(id)}
  >
    <div className="grid grid-cols-[7.5em_minmax(0,1fr)] items-baseline gap-x-2.5">
      <div className="flex min-w-0 flex-col items-start gap-0.5">
        <span
          data-note-kind={kind?.trim() || undefined}
          className="max-w-full truncate font-sans text-[10.5px] font-semibold uppercase leading-[1.7] tracking-[0.04em]"
          style={{ color: noteKindColor(kind) }}
        >
          {noteKindLabel(kind)}
        </span>
        {wholeFile && (
          <span data-note-whole-file="" className="text-[10px] leading-snug text-muted-foreground" title="This note is about the whole file">
            whole file
          </span>
        )}
        {postedAt && (
          <span data-comment-posted="" className="flex-none rounded-full border border-border px-1.5 text-[10px] leading-snug text-muted-foreground" title="Posted to the pull request">Posted</span>
        )}
        {status && <NoteStatusChip status={status} onReveal={onReveal} />}
      </div>
      <div className="min-w-0">
        {text && <ClampedCommentBody className="review-comment-body">{renderInlineMarkdown(text)}</ClampedCommentBody>}
        {children}
      </div>
    </div>
    <NoteRowActions onComment={onComment} onHide={onHide} selected={selected} />
  </div>
);

/** Where a comment stands on the forge: "Pending on GitHub" (only its author sees it there) or "Posted". */
export const ForgeStateChip: React.FC<{ state: 'pending' | 'posted'; forge?: string }> = ({ state, forge = 'GitHub' }) => (
  <span
    data-forge-state={state}
    className={`flex-none rounded-full border px-1.5 py-px text-[10px] font-medium leading-tight ${state === 'posted' ? 'border-success/40 text-success' : 'border-warning/60 text-warning'}`}
  >
    {state === 'posted' ? 'Posted' : `Pending on ${forge}`}
  </span>
);
