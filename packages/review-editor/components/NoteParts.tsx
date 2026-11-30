import React from 'react';
import { NoteKindDot, noteKindColor } from '@plannotator/ui/components/NoteKindBadge';
import { NOTE_STATUS_LABEL, noteKindLabel, type NoteStatus } from '@plannotator/ui/utils/noteAnnotations';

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
  /** Ask the session's agent for this comment's wording now, the review staying open (absent: no live channel). */
  onAskClaude?: () => void;
}> = ({ fromNote, forClaude, waiting, onAskClaude }) => {
  if (!fromNote) return null;
  return (
    <div className="mb-1 flex flex-col gap-0.5" data-comment-from-note="">
      <NoteOrigin kind={fromNote.kind} />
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
    data-note-status={status.state}
    disabled={!onReveal}
    title="Go to the comment"
    onClick={(e) => { e.stopPropagation(); onReveal?.(status.commentId); }}
    className={`flex-none rounded-full border px-1.5 py-px text-[10px] font-medium leading-tight ${
      status.state === 'waiting' ? 'border-dashed border-border text-muted-foreground' : status.state === 'posted' ? 'border-success/40 text-success' : 'border-primary/40 text-primary'
    } enabled:hover:bg-muted`}
  >
    {NOTE_STATUS_LABEL[status.state]}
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
