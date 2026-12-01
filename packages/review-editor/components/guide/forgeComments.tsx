import React, { useMemo, useState } from 'react';
import type { GuideDiffRange } from '@plannotator/core/guide-notes';
import { getPlatformLabel, type PRContext, type PRMetadata, type PRReviewThread } from '@plannotator/shared/pr-types';
import { MarkdownBody } from '../MarkdownBody';
import { Reactions } from '../Reactions';
import { ClampedCommentBody } from '../ClampedCommentBody';
import { proxiesGitHubImages } from '../../utils/prImage';
import type { HostLineNote } from '../hostLineNotes';
import { prThreadPlace } from '../../live/PRThreadCard';
import type { ForgeThreadOrigin } from '../../utils/forgeLinks';
import { NoteOrigin, ForgeStateChip } from '../NoteParts';
import { NOTE_WORDING_LABEL } from '@plannotator/ui/utils/noteAnnotations';

/** A thread that is the reviewer's own comment: the note it came from, who worded it, and where it stands. */
export function ThreadOriginLine({ origin, forge }: { origin?: ForgeThreadOrigin; forge: string }) {
  if (!origin) return null;
  return (
    <span data-forge-thread-origin="" className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
      {origin.fromNote && <NoteOrigin kind={origin.kind} />}
      {origin.fromNote && origin.wording && <span className="text-xs text-muted-foreground">· {NOTE_WORDING_LABEL[origin.wording]}</span>}
      <ForgeStateChip state={origin.pending ? 'pending' : 'posted'} forge={forge} />
    </span>
  );
}

/**
 * Comments already on the pull request, read only, inside a guided review: each review thread on its line in the
 * chapter's code, a chapter's threads listed at its foot, and the PR's general comments and review summaries in one
 * Discussion block under the guide's header. Every one opens on the forge in a new tab; nothing is posted from here.
 */

const day = (iso: string) => new Date(iso).toLocaleDateString([], { month: 'short', day: 'numeric' });

/** A comment's text as the forge shows it: HTML comments (bots' hidden markers) are not drawn there either. */
export function visibleBody(text: string): string {
  return text.replace(/<!--[\s\S]*?-->/g, '').trim();
}

/** A comment as one line of plain words, for a preview: no HTML, Markdown markers, link targets or table rules. */
export function plainSnippet(text: string): string {
  return visibleBody(text)
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
    .replace(/^\s*\|?\s*:?-{2,}.*$/gm, ' ')
    .replace(/\|/g, ' ')
    .replace(/(\*\*|__|~~|`+)/g, '')
    .replace(/&nbsp;|&amp;|&lt;|&gt;/g, (m) => ({ '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>' })[m] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
}

function firstLine(text: string): string {
  return plainSnippet(text);
}

/** "Open on GitHub ↗": the forge's own page for a comment, in a new tab. */
export function OpenOnForge({ url, forge, className = '' }: { url?: string; forge: string; className?: string }) {
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      data-forge-open=""
      onClick={(e) => e.stopPropagation()}
      className={`inline-flex flex-none items-center gap-1 rounded px-1.5 py-0.5 text-[11px] leading-none text-muted-foreground transition-colors hover:bg-muted hover:text-foreground ${className}`}
      title={`Open on ${forge} in a new tab`}
    >
      Open on {forge}
      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5" />
      </svg>
    </a>
  );
}

/** One review thread from the forge, on its line: who said what, replies under it, read only. A resolved one starts folded. */
export function ForgeThreadCard({ thread, forge, pr, origin }: { thread: PRReviewThread; forge: string; pr: PRMetadata | null; origin?: ForgeThreadOrigin }) {
  const [open, setOpen] = useState(!thread.isResolved);
  const shown = thread.comments.filter((c) => !c.isMinimized);
  const first = shown[0] ?? thread.comments[0];
  const images = proxiesGitHubImages(pr);
  if (!first) return null;
  return (
    <div
      data-forge-thread={thread.id}
      data-forge-thread-state={thread.isResolved ? 'resolved' : thread.isOutdated ? 'outdated' : 'open'}
      className="review-comment is-forge mx-2 my-1 rounded border border-border bg-card"
    >
      <div className="flex items-center gap-1.5 px-3 py-1.5 text-[12px] text-muted-foreground">
        <span className="font-sans text-[10.5px] font-semibold uppercase tracking-[0.04em] text-foreground/80">{forge}</span>
        <span className="font-medium text-foreground">{first.author}</span>
        <span>{day(first.createdAt)}</span>
        {shown.length > 1 && <span>· {shown.length - 1} repl{shown.length === 2 ? 'y' : 'ies'}</span>}
        {thread.isResolved && <span className="rounded-full border border-border px-1.5 text-[10px]">Resolved</span>}
        {thread.isOutdated && <span className="rounded-full border border-border px-1.5 text-[10px]">Outdated</span>}
        <span className="flex-1" />
        {thread.isResolved && (
          <button type="button" onClick={() => setOpen((o) => !o)} className="rounded px-1.5 py-0.5 text-[11px] hover:bg-muted hover:text-foreground">
            {open ? 'Hide' : 'Show'}
          </button>
        )}
        <OpenOnForge url={first.url} forge={forge} />
      </div>
      {origin && (
        <div className="px-3 pb-1.5">
          <ThreadOriginLine origin={origin} forge={forge} />
        </div>
      )}
      {open && (
        <div className="divide-y divide-border border-t border-border">
          {shown.map((comment) => (
            <div key={comment.id} className="flex flex-col gap-1 px-3 py-2">
              {comment !== first && (
                <div className="flex items-baseline gap-1.5 text-[12px] text-muted-foreground">
                  <span className="font-medium text-foreground">{comment.author}</span>
                  <span>{day(comment.createdAt)}</span>
                </div>
              )}
              <ClampedCommentBody>
                <MarkdownBody prMedia authenticatedImages={images} forgejoPR={pr} markdown={visibleBody(comment.body)} textClassName="text-[13px]" />
              </ClampedCommentBody>
              <Reactions reactions={comment.reactions} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** The forge's review threads as notes drawn under their lines in a guide's code. Threads with no line are left to the chapter list. */
export function forgeThreadLineNotes(
  threads: readonly PRReviewThread[] | null | undefined,
  forge: string,
  pr: PRMetadata | null,
  originOf?: (thread: PRReviewThread) => ForgeThreadOrigin | undefined,
): HostLineNote[] {
  return (threads ?? []).flatMap((thread) => {
    const place = prThreadPlace(thread);
    if (!place) return [];
    const origin = originOf?.(thread);
    return [{
      id: `forge:${thread.id}`,
      filePath: thread.path,
      line: place.line,
      side: place.side,
      key: JSON.stringify([thread.comments.map((c) => [c.id, c.body.length, c.reactions?.length ?? 0]), thread.isResolved, thread.isOutdated, origin ?? null]),
      render: () => <ForgeThreadCard thread={thread} forge={forge} pr={pr} origin={origin} />,
    }];
  });
}

/** The threads a chapter shows: on its files, and inside its ranges when it holds a file only in parts. Threads with no line count for the whole file. */
export function chapterThreads(
  threads: readonly PRReviewThread[],
  files: readonly string[],
  ranges?: ReadonlyMap<string, readonly GuideDiffRange[]>,
): PRReviewThread[] {
  const set = new Set(files);
  return threads.filter((thread) => {
    if (!set.has(thread.path)) return false;
    const cut = ranges?.get(thread.path);
    const place = prThreadPlace(thread);
    if (!cut || cut.length === 0 || !place) return true;
    return cut.some((r) => r.side === place.side && place.line >= r.start && place.line <= r.end);
  });
}

/** At a chapter's foot: the forge's threads on its code, one line each, with a way to the forge. */
export function GuideChapterComments({
  threads,
  forge,
  onReveal,
}: {
  threads: readonly PRReviewThread[];
  forge: string;
  onReveal?: (filePath: string) => void;
}) {
  if (threads.length === 0) return null;
  const open = threads.filter((t) => !t.isResolved).length;
  return (
    <section data-guide-chapter-comments="" className="mt-4 border-t border-border/60 pt-3">
      <div className="mb-1.5 flex items-baseline justify-between gap-2 text-[11px] font-medium uppercase tracking-[0.04em] text-muted-foreground">
        <span>Comments on {forge} <span className="tabular-nums">{threads.length}</span></span>
        {open < threads.length && <span className="normal-case tracking-normal">{threads.length - open} resolved</span>}
      </div>
      <ul className="flex flex-col">
        {threads.map((thread) => {
          const first = thread.comments.find((c) => !c.isMinimized) ?? thread.comments[0];
          if (!first) return null;
          const place = prThreadPlace(thread);
          return (
            <li key={thread.id} data-guide-chapter-comment={thread.id} className={`group flex items-center gap-2 rounded px-1 py-1 hover:bg-muted/50 ${thread.isResolved ? 'opacity-60' : ''}`}>
              <button
                type="button"
                onClick={() => onReveal?.(thread.path)}
                className="flex min-w-0 flex-1 items-baseline gap-2 text-left text-[12.5px]"
                title={`${thread.path}${place ? `:${place.line}` : ''}`}
              >
                <span className="flex-none font-medium text-foreground">{first.author}</span>
                <span className="min-w-0 truncate text-muted-foreground">{firstLine(first.body)}</span>
                {thread.comments.length > 1 && <span className="flex-none text-[11px] text-muted-foreground">+{thread.comments.length - 1}</span>}
              </button>
              <OpenOnForge url={first.url} forge={forge} className="opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100" />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export type DiscussionEntry =
  | { kind: 'comment'; id: string; author: string; at: string; body: string; url?: string; reactions?: PRContext['comments'][number]['reactions'] }
  | { kind: 'review'; id: string; author: string; at: string; body: string; url?: string; state: string };

const REVIEW_STATE: Record<string, string> = {
  APPROVED: 'Approved',
  CHANGES_REQUESTED: 'Changes requested',
  COMMENTED: 'Commented',
  DISMISSED: 'Dismissed',
};

/**
 * The PR's general comments and review summaries, oldest first. A review that only wraps line comments (Commented,
 * no text) is not an entry, nor is a pending one: the person's own pending comments are shown as pending.
 */
export function discussionEntries(context: PRContext | null | undefined): DiscussionEntry[] {
  if (!context) return [];
  const comments: DiscussionEntry[] = context.comments.map((c) => ({ kind: 'comment', id: c.id, author: c.author, at: c.createdAt, body: c.body, url: c.url, reactions: c.reactions }));
  const reviews: DiscussionEntry[] = context.reviews
    .filter((r) => r.state !== 'PENDING' && (visibleBody(r.body) || r.state !== 'COMMENTED'))
    .map((r) => ({ kind: 'review', id: r.id, author: r.author, at: r.submittedAt, body: r.body, url: r.url, state: r.state }));
  return [...comments, ...reviews].sort((a, b) => a.at.localeCompare(b.at));
}

export const reviewStateLabel = (state: string) => REVIEW_STATE[state] ?? state;

/** How many of the newest entries the Discussion shows before "Show all". */
const DISCUSSION_SHOWN = 3;

/** Under the guide's header: the PR's general comments and review summaries, oldest first, read only. */
export function GuideDiscussion({ context, pr }: { context: PRContext | null; pr: PRMetadata | null }) {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState(false);
  const forge = pr ? getPlatformLabel(pr) : 'GitHub';
  const images = proxiesGitHubImages(pr);
  const entries = useMemo(() => discussionEntries(context), [context]);
  if (entries.length === 0) return null;
  const shown = all ? entries : entries.slice(-DISCUSSION_SHOWN);
  const last = entries[entries.length - 1]!;
  return (
    <section data-guide-discussion="" data-open={open ? '' : undefined} className="mt-5 max-w-[72ch] rounded-lg border border-border/60 bg-card/50">
      <div className={`flex items-center justify-between gap-2 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.04em] text-muted-foreground ${open ? 'border-b border-border/60' : ''}`}>
        <button type="button" onClick={() => setOpen((o) => !o)} className="flex min-w-0 items-center gap-1.5 text-left hover:text-foreground" aria-expanded={open}>
          <svg className={`h-3 w-3 flex-none transition-transform ${open ? 'rotate-90' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
          </svg>
          <span>Discussion on {forge} <span className="tabular-nums">{entries.length}</span></span>
          {!open && <span className="min-w-0 truncate normal-case tracking-normal">· last: {last.author}, {day(last.at)}</span>}
        </button>
        {open && entries.length > DISCUSSION_SHOWN && (
          <button type="button" onClick={() => setAll((a) => !a)} className="normal-case tracking-normal hover:text-foreground">
            {all ? `Show the last ${DISCUSSION_SHOWN}` : `Show all ${entries.length}`}
          </button>
        )}
      </div>
      {open && <ul className="divide-y divide-border/60">
        {shown.map((entry) => (
          <li key={`${entry.kind}:${entry.id}`} data-guide-discussion-entry={entry.kind} className="flex flex-col gap-1 px-4 py-2.5">
            <div className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
              <span className="font-medium text-foreground">{entry.author}</span>
              {entry.kind === 'review' && <span className="rounded-full border border-border px-1.5 text-[10px]">{REVIEW_STATE[entry.state] ?? entry.state}</span>}
              <span>{day(entry.at)}</span>
              <span className="flex-1" />
              <OpenOnForge url={entry.url ?? pr?.url} forge={forge} />
            </div>
            {visibleBody(entry.body) && (
              <ClampedCommentBody>
                <MarkdownBody prMedia authenticatedImages={images} forgejoPR={pr} markdown={visibleBody(entry.body)} textClassName="text-[13px]" />
              </ClampedCommentBody>
            )}
            {entry.kind === 'comment' && <Reactions reactions={entry.reactions} />}
          </li>
        ))}
      </ul>}
    </section>
  );
}

// --- The review sidebar's Comments tab: the forge's comments beside the reviewer's own, read only -------------------

/** A comment the person left in their pending review on the forge: only they see it until the review is submitted. */
export interface PendingForgeComment {
  path: string;
  line: number | null;
  body: string;
}

const sidebarCard = 'group relative w-full rounded-md border border-border/60 bg-card/40 px-2.5 py-2 text-left text-xs transition-colors hover:border-border';

function SidebarBadge({ children, tone = 'muted' }: { children: React.ReactNode; tone?: 'muted' | 'pending' }) {
  return (
    <span className={`flex-none rounded border px-1.5 text-[11px] leading-[18px] ${tone === 'pending' ? 'border-warning/60 text-warning' : 'border-border text-muted-foreground'}`}>
      {children}
    </span>
  );
}

/** A review thread from the forge in the sidebar: who, where, the first words; a click shows its line, the link opens it on the forge. */
export function ForgeSidebarThread({
  thread,
  forge,
  pending = false,
  origin,
  onReveal,
}: {
  thread: PRReviewThread;
  forge: string;
  pending?: boolean;
  origin?: ForgeThreadOrigin;
  onReveal?: (thread: PRReviewThread) => void;
}) {
  const [repliesOpen, setRepliesOpen] = useState(false);
  const shown = thread.comments.filter((c) => !c.isMinimized);
  const first = shown[0] ?? thread.comments[0];
  if (!first) return null;
  const replies = shown.slice(1);
  const place = prThreadPlace(thread);
  return (
    <div data-sidebar-forge-thread={thread.id} className={`${sidebarCard} ${thread.isResolved ? 'opacity-60' : ''}`}>
      <button type="button" onClick={() => onReveal?.(thread)} className="block w-full text-left">
        <span className="mb-1 flex items-center gap-1.5 text-muted-foreground">
          {pending && !origin ? <SidebarBadge tone="pending">Pending on {forge}</SidebarBadge> : <SidebarBadge>{forge}</SidebarBadge>}
          {place && <span className="font-mono">L{place.line}</span>}
          <span className="min-w-0 truncate font-medium text-foreground">{first.author}</span>
          {thread.isResolved && <span>· resolved</span>}
          {thread.isOutdated && <span>· outdated</span>}
          <span className="ml-auto flex-none">{day(first.createdAt)}</span>
        </span>
        {origin && <span className="mb-1 block"><ThreadOriginLine origin={origin} forge={forge} /></span>}
        <span className="line-clamp-2 text-[12.5px] leading-snug text-foreground/90">{firstLine(first.body)}</span>
      </button>
      {replies.length > 0 && (
        <button
          type="button"
          data-forge-replies-toggle=""
          aria-expanded={repliesOpen}
          onClick={() => setRepliesOpen((o) => !o)}
          className="mt-1 text-[11px] text-muted-foreground hover:text-foreground"
        >
          {repliesOpen ? 'Hide replies' : `${replies.length} repl${replies.length === 1 ? 'y' : 'ies'}`}
        </button>
      )}
      {repliesOpen && (
        <ul data-forge-replies="" className="mt-1 flex flex-col gap-1.5 border-l border-border pl-2">
          {replies.map((reply) => (
            <li key={reply.id} className="text-[12px] leading-snug">
              <span className="mr-1 font-medium text-foreground">{reply.author}</span>
              <span className="mr-1 text-muted-foreground">{day(reply.createdAt)}</span>
              <span className="line-clamp-3 text-foreground/90">{firstLine(reply.body)}</span>
            </li>
          ))}
        </ul>
      )}
      <OpenOnForge url={first.url} forge={forge} className="absolute right-1 top-1 bg-card opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100" />
    </div>
  );
}

/** A general comment or a review summary from the forge, in the sidebar's Global comments. */
export function ForgeSidebarEntry({ entry, forge, prUrl }: { entry: DiscussionEntry; forge: string; prUrl?: string }) {
  const text = firstLine(entry.body);
  return (
    <div data-sidebar-forge-entry={entry.kind} className={sidebarCard}>
      <span className="mb-1 flex items-center gap-1.5 text-muted-foreground">
        <SidebarBadge>{forge}</SidebarBadge>
        <span className="min-w-0 truncate font-medium text-foreground">{entry.author}</span>
        {entry.kind === 'review' && <span className="flex-none">· {reviewStateLabel(entry.state)}</span>}
        <span className="ml-auto flex-none">{day(entry.at)}</span>
      </span>
      {text && <span className="line-clamp-2 text-[12.5px] leading-snug text-foreground/90">{text}</span>}
      <OpenOnForge url={entry.url ?? prUrl} forge={forge} className="absolute bottom-1 right-1 bg-card opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100" />
    </div>
  );
}

/** One of the person's pending comments on the forge: not submitted yet, so only they see it there. */
export function ForgeSidebarPending({ comment, forge, prUrl, onReveal }: { comment: PendingForgeComment; forge: string; prUrl?: string; onReveal?: (comment: PendingForgeComment) => void }) {
  return (
    <div data-sidebar-forge-pending="" className={sidebarCard}>
      <button type="button" onClick={() => onReveal?.(comment)} className="block w-full text-left">
        <span className="mb-1 flex items-center gap-1.5 text-muted-foreground">
          <SidebarBadge tone="pending">Pending on {forge}</SidebarBadge>
          {comment.line ? <span className="font-mono">L{comment.line}</span> : <span>whole file</span>}
        </span>
        <span className="line-clamp-2 text-[12.5px] leading-snug text-foreground/90">{firstLine(comment.body)}</span>
      </button>
      <OpenOnForge url={prUrl ? `${prUrl}/files` : undefined} forge={forge} className="absolute bottom-1 right-1 bg-card opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 [@media(hover:none)]:opacity-100" />
    </div>
  );
}

/**
 * The person's pending comments that the forge does not already list in its threads (GitHub lists a pending comment in
 * the viewer's own threads too): shown once, as pending.
 */
export function pendingNotInThreads(pending: readonly PendingForgeComment[], threads: readonly PRReviewThread[] | null | undefined): PendingForgeComment[] {
  const inThreads = new Set((threads ?? []).flatMap((t) => t.comments.map((c) => `${t.path}\u0000${c.body.trim()}`)));
  return pending.filter((p) => !inThreads.has(`${p.path}\u0000${p.body.trim()}`));
}

/** Whether a thread is one of the person's pending comments (its first comment is one of them). */
export function isPendingThread(thread: PRReviewThread, pending: readonly PendingForgeComment[]): boolean {
  const first = thread.comments[0];
  return !!first && pending.some((p) => p.path === thread.path && p.body.trim() === first.body.trim());
}
