import React, { useMemo, useState } from 'react';
import type { GuideDiffRange } from '@plannotator/core/guide-notes';
import { getPlatformLabel, type PRContext, type PRMetadata, type PRReviewThread } from '@plannotator/shared/pr-types';
import { MarkdownBody } from '../MarkdownBody';
import { threadCodeContext } from '../../utils/threadCode';
import { Reactions } from '../Reactions';
import { emojifyMarkdown } from '../../utils/emojiShortcodes';
import { ClampedCommentBody } from '../ClampedCommentBody';
import { proxiesGitHubImages } from '../../utils/prImage';
import type { HostLineNote } from '../hostLineNotes';
import { prThreadPlace } from '../../live/PRThreadCard';
import type { ForgeThreadOrigin } from '../../utils/forgeLinks';
import { NoteOrigin, ForgeStateChip } from '../NoteParts';
import { NOTE_WORDING_LABEL } from '@plannotator/ui/utils/noteAnnotations';
import { Avatar } from '../Avatar';
import { fullTime, relativeTime } from '../../utils/relativeTime';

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

/** An account the forge runs for an app (GitHub Actions, Linear, a code scanner): its comments fold away by default. */
export function isBotAuthor(author: { author: string; isBot?: boolean }): boolean {
  return author.isBot === true || /\[bot\]$/i.test(author.author);
}

/** A login as the forge shows it, without the `[bot]` suffix (the bot badge says it). */
const shownName = (name: string) => name.replace(/\[bot\]$/i, '');

/** When, as GitHub says it ("3 h ago", "yesterday", "Nov 30"), the full date and time on hover. */
export function When({ at, className = '' }: { at: string; className?: string }) {
  const label = relativeTime(at);
  if (!label) return null;
  return (
    <time dateTime={at} title={fullTime(at)} className={className}>
      {label}
    </time>
  );
}

/** Who wrote it: their avatar, their name, and a "bot" badge for an app's account. */
export function ForgeAuthor({ name, avatarUrl, isBot, size = 16, className = '' }: { name: string; avatarUrl?: string; isBot?: boolean; size?: number; className?: string }) {
  const bot = isBotAuthor({ author: name, isBot });
  return (
    <span data-forge-author={name} className={`inline-flex min-w-0 items-center gap-1.5 ${className}`}>
      <Avatar src={avatarUrl} name={shownName(name)} size={size} />
      <span className="min-w-0 truncate font-medium text-foreground">{shownName(name)}</span>
      {bot && <span className="flex-none rounded border border-border px-1 text-[9.5px] font-medium uppercase leading-[14px] tracking-[0.03em] text-muted-foreground">bot</span>}
    </span>
  );
}

/** A comment's text as the forge shows it: HTML comments (bots' hidden markers) are not drawn there either. */
export function visibleBody(text: string): string {
  return text.replace(/<!--[\s\S]*?-->/g, '').trim();
}

/** A comment as one line of plain words, for a preview: no HTML, Markdown markers, link targets or table rules. */
export function plainSnippet(text: string): string {
  return emojifyMarkdown(visibleBody(text))
    .replace(/<[^>]+>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
    .replace(/^\s*\|?\s*:?-{2,}.*$/gm, ' ')
    .replace(/\|/g, ' ')
    .replace(/(\*\*|__|~~|`+)/g, '')
    .replace(/&(nbsp|ensp|emsp|thinsp|amp|lt|gt|quot|#\d+|#x[0-9a-f]+);/gi, (m, name: string) => {
      const named: Record<string, string> = { nbsp: ' ', ensp: ' ', emsp: ' ', thinsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"' };
      const key = name.toLowerCase();
      if (key in named) return named[key]!;
      const code = key.startsWith('#x') ? parseInt(key.slice(2), 16) : parseInt(key.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function firstLine(text: string): string {
  return plainSnippet(text);
}

/** "Open on GitHub ↗": the forge's own page for a comment, in a new tab. */
export function OpenOnForge({ url, forge, className = '', iconOnly = false }: { url?: string; forge: string; className?: string; iconOnly?: boolean }) {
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
      aria-label={iconOnly ? `Open on ${forge}` : undefined}
    >
      {!iconOnly && `Open on ${forge}`}
      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5" />
      </svg>
    </a>
  );
}

/**
 * After a jump to a thread's line, bring its card in the code to the middle of the view. The jump opens the file, but
 * a guide draws a file's rows only near the view (its file opens at the top), so the card may not exist yet: the
 * guide's page is moved down through the file, a screen at a time, until the card is drawn, then the card is centred.
 */
export function scrollToForgeThread(threadId: string, filePath?: string): void {
  if (typeof window === 'undefined') return;
  const visibleCard = () =>
    [...document.querySelectorAll(`[data-forge-thread="${CSS.escape(threadId)}"]`)].find((el) => el.getBoundingClientRect().height > 0);
  const shellOf = () =>
    filePath
      ? [...document.querySelectorAll('[data-guide-file-path]')].find(
          (el) => el.getAttribute('data-guide-file-path') === filePath && el.getBoundingClientRect().height > 0,
        )
      : undefined;
  const scrollerOf = (el: Element): HTMLElement | null => {
    for (let at = el.parentElement; at; at = at.parentElement) {
      const overflow = getComputedStyle(at).overflowY;
      if ((overflow === 'auto' || overflow === 'scroll') && at.scrollHeight > at.clientHeight) return at;
    }
    return null;
  };
  let tries = 0;
  let stepped = false;
  const attempt = () => {
    const card = visibleCard();
    if (card) {
      card.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    if (++tries > 24) return;
    const shell = shellOf();
    const scroller = shell ? scrollerOf(shell) : null;
    if (shell && scroller) {
      const shellBox = shell.getBoundingClientRect();
      const viewBox = scroller.getBoundingClientRect();
      if (!stepped) {
        // First the file's top at the top of the view, then down a screen at a time while the file goes on.
        scroller.scrollTop += shellBox.top - viewBox.top;
        stepped = true;
      } else if (shellBox.bottom > viewBox.bottom) {
        scroller.scrollTop += Math.max(200, scroller.clientHeight * 0.8);
      }
    }
    window.setTimeout(attempt, 140);
  };
  window.setTimeout(attempt, 120);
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
        <ForgeAuthor name={first.author} avatarUrl={first.avatarUrl} isBot={first.isBot} size={16} />
        <When at={first.createdAt} />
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
                <div className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
                  <ForgeAuthor name={comment.author} avatarUrl={comment.avatarUrl} isBot={comment.isBot} size={16} />
                  <When at={comment.createdAt} />
                </div>
              )}
              <ClampedCommentBody>
                <MarkdownBody prMedia authenticatedImages={images} forgejoPR={pr} markdown={visibleBody(comment.body)} code={threadCodeContext(thread)} textClassName="text-[13px]" />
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

/** In a chapter's header: how many of its threads on the forge are still open, "💬 2". Nothing when none are. */
export function ChapterOpenComments({ threads, forge }: { threads: readonly PRReviewThread[]; forge: string }) {
  const open = threads.filter((t) => !t.isResolved).length;
  if (open === 0) return null;
  const label = `${open} open comment${open === 1 ? '' : 's'} on ${forge} in this chapter`;
  return (
    <span data-guide-chapter-open-comments={open} title={label} aria-label={label} className="inline-flex flex-shrink-0 items-center gap-1 rounded-full border border-border px-1.5 text-[11px] leading-[18px] text-muted-foreground tabular-nums">
      <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h8M8 14h5M21 12c0 4.4-4 8-9 8-1.5 0-2.9-.3-4.1-.9L3 20l1.3-3.9C3.5 14.9 3 13.5 3 12c0-4.4 4-8 9-8s9 3.6 9 8z" />
      </svg>
      {open}
    </span>
  );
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
                <ForgeAuthor name={first.author} avatarUrl={first.avatarUrl} isBot={first.isBot} size={14} className="flex-none self-center" />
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
  | { kind: 'comment'; id: string; author: string; avatarUrl?: string; isBot?: boolean; at: string; body: string; url?: string; reactions?: PRContext['comments'][number]['reactions'] }
  | { kind: 'review'; id: string; author: string; avatarUrl?: string; isBot?: boolean; at: string; body: string; url?: string; state: string };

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
  const comments: DiscussionEntry[] = context.comments.map((c) => ({ kind: 'comment', id: c.id, author: c.author, avatarUrl: c.avatarUrl, isBot: isBotAuthor(c), at: c.createdAt, body: c.body, url: c.url, reactions: c.reactions }));
  const reviews: DiscussionEntry[] = context.reviews
    .filter((r) => r.state !== 'PENDING' && (visibleBody(r.body) || r.state !== 'COMMENTED'))
    .map((r) => ({ kind: 'review', id: r.id, author: r.author, avatarUrl: r.avatarUrl, isBot: isBotAuthor(r), at: r.submittedAt, body: r.body, url: r.url, state: r.state }));
  return [...comments, ...reviews].sort((a, b) => a.at.localeCompare(b.at));
}

export const reviewStateLabel = (state: string) => REVIEW_STATE[state] ?? state;

/** A review's verdict as GitHub shows it in a timeline: a mark and the words, in the verdict's colour. */
const REVIEW_EVENT: Record<string, { mark: string; verb: string; tone: string }> = {
  APPROVED: { mark: '✓', verb: 'approved these changes', tone: 'text-success border-success/40 bg-success/10' },
  CHANGES_REQUESTED: { mark: '±', verb: 'requested changes', tone: 'text-destructive border-destructive/40 bg-destructive/10' },
  DISMISSED: { mark: '⊘', verb: "'s review was dismissed", tone: 'text-muted-foreground border-border bg-muted/40' },
  COMMENTED: { mark: '💬', verb: 'reviewed', tone: 'text-muted-foreground border-border bg-muted/40' },
};

export function reviewEvent(state: string) {
  return REVIEW_EVENT[state] ?? { mark: '•', verb: reviewStateLabel(state).toLowerCase(), tone: 'text-muted-foreground border-border bg-muted/40' };
}

/** A review's verdict as a coloured badge (beside a review that has words). */
export function ReviewStateBadge({ state }: { state: string }) {
  const event = reviewEvent(state);
  return (
    <span data-review-state={state} className={`inline-flex flex-none items-center gap-1 rounded-full border px-1.5 text-[10.5px] font-medium leading-[18px] ${event.tone}`}>
      <span aria-hidden>{event.mark}</span>
      {reviewStateLabel(state)}
    </span>
  );
}

/** A review with no words of its own, as one line: "✓ ann approved these changes · Nov 30". */
export function ReviewEventLine({ author, avatarUrl, state, at, url, forge, className = '', compact = false }: { author: string; avatarUrl?: string; state: string; at: string; url?: string; forge: string; className?: string; compact?: boolean }) {
  const event = reviewEvent(state);
  // In a narrow panel: the verdict's own word ("Approved"), no avatar, and the date as the link, so the name keeps its room.
  const verb = compact ? reviewStateLabel(state).toLowerCase() : event.verb;
  return (
    <div data-review-event={state} className={`flex min-w-0 items-center ${compact ? 'gap-1.5' : 'gap-2'} text-[12.5px] text-muted-foreground ${className}`}>
      <span aria-hidden className={`flex h-5 w-5 flex-none items-center justify-center rounded-full border text-[11px] ${event.tone}`}>{event.mark}</span>
      <span className="flex min-w-0 items-center">
        {compact ? <span className="min-w-0 truncate font-medium text-foreground">{shownName(author)}</span> : <ForgeAuthor name={author} avatarUrl={avatarUrl} size={16} className="min-w-0" />}
        <span className="flex-none whitespace-pre">{verb.startsWith("'") ? verb : ` ${verb}`}</span>
      </span>
      {compact ? (
        // In a narrow panel the date is the link, as on GitHub, so the name keeps its room.
        <a href={url} target="_blank" rel="noreferrer" data-forge-open="" onClick={(e) => e.stopPropagation()} title={`Open on ${forge} in a new tab`} className="flex-none hover:text-foreground hover:underline">
          · <When at={at} />
        </a>
      ) : (
        <>
          <span className="flex-none">· <When at={at} /></span>
          <span className="flex-1" />
          <OpenOnForge url={url} forge={forge} />
        </>
      )}
    </div>
  );
}

/** How many of the newest entries the Discussion shows before "Show all". */
const DISCUSSION_SHOWN = 3;

/** A list's bots, as one line: "4 from bots: github-actions, linear". */
export function botsSummary(entries: readonly { author: string }[]): string {
  const names = [...new Set(entries.map((e) => shownName(e.author)))];
  const shown = names.slice(0, 3).join(', ') + (names.length > 3 ? `, +${names.length - 3}` : '');
  return `${entries.length} from bot${entries.length === 1 ? '' : 's'}: ${shown}`;
}

/** The control that shows or folds a list's bot comments. */
export function BotsToggle({ bots, shown, onToggle, className = '' }: { bots: readonly { author: string }[]; shown: boolean; onToggle: () => void; className?: string }) {
  if (bots.length === 0) return null;
  return (
    <button
      type="button"
      data-forge-bots-toggle={shown ? 'shown' : 'folded'}
      onClick={onToggle}
      aria-expanded={shown}
      className={`flex w-full min-w-0 items-center gap-1.5 text-left text-[11.5px] text-muted-foreground hover:text-foreground ${className}`}
    >
      <svg className={`h-3 w-3 flex-none transition-transform ${shown ? 'rotate-90' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
      </svg>
      <span className="min-w-0 truncate">{shown ? 'Fold' : 'Show'} {botsSummary(bots)}</span>
    </button>
  );
}

/** Under the guide's header: the PR's general comments and review summaries, oldest first, read only. Bots' comments fold into one line. */
export function GuideDiscussion({ context, pr }: { context: PRContext | null; pr: PRMetadata | null }) {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState(false);
  const [showBots, setShowBots] = useState(false);
  const [target, setTarget] = useState<string | null>(null);
  const forge = pr ? getPlatformLabel(pr) : 'GitHub';
  const listRef = React.useRef<HTMLUListElement>(null);
  const entries = useMemo(() => discussionEntries(context), [context]);
  const entriesRef = React.useRef(entries);
  entriesRef.current = entries;
  React.useEffect(() => {
    const onReveal = (event: Event) => {
      const id = (event as CustomEvent<{ id: string }>).detail?.id;
      if (!id) return;
      setOpen(true);
      setAll(true);
      if (entriesRef.current.some((e) => `${e.kind}:${e.id}` === id && e.isBot)) setShowBots(true);
      setTarget(id);
    };
    window.addEventListener(GUIDE_DISCUSSION_REVEAL, onReveal);
    return () => window.removeEventListener(GUIDE_DISCUSSION_REVEAL, onReveal);
  }, []);
  React.useEffect(() => {
    if (!target || !open) return;
    listRef.current?.querySelector(`[data-guide-discussion-id="${CSS.escape(target)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [target, open, all, showBots]);
  const images = proxiesGitHubImages(pr);
  if (entries.length === 0) return null;
  const bots = entries.filter((e) => e.isBot);
  const visible = showBots ? entries : entries.filter((e) => !e.isBot);
  const shown = all ? visible : visible.slice(-DISCUSSION_SHOWN);
  const last = [...entries].reverse().find((e) => !e.isBot) ?? entries[entries.length - 1]!;
  return (
    <section data-guide-discussion="" data-open={open ? '' : undefined} className="mt-5 max-w-[72ch] rounded-lg border border-border/60 bg-card/50">
      <div className={`flex items-center justify-between gap-2 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.04em] text-muted-foreground ${open ? 'border-b border-border/60' : ''}`}>
        <button type="button" onClick={() => setOpen((o) => !o)} className="flex min-w-0 items-center gap-1.5 text-left hover:text-foreground" aria-expanded={open}>
          <svg className={`h-3 w-3 flex-none transition-transform ${open ? 'rotate-90' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
          </svg>
          <span>Discussion on {forge} <span className="tabular-nums">{entries.length}</span></span>
          {!open && <span className="min-w-0 truncate normal-case tracking-normal">· last: {shownName(last.author)}, {relativeTime(last.at)}</span>}
        </button>
        {open && visible.length > DISCUSSION_SHOWN && (
          <button type="button" onClick={() => setAll((a) => !a)} className="normal-case tracking-normal hover:text-foreground">
            {all ? `Show the last ${DISCUSSION_SHOWN}` : `Show all ${visible.length}`}
          </button>
        )}
      </div>
      {open && <ul ref={listRef} className="divide-y divide-border/60">
        {shown.map((entry) => (
          entry.kind === 'review' && !visibleBody(entry.body) ? (
            <li
              key={`${entry.kind}:${entry.id}`}
              data-guide-discussion-entry={entry.kind}
              data-guide-discussion-id={`${entry.kind}:${entry.id}`}
              className={`px-4 py-2 transition-colors ${target === `${entry.kind}:${entry.id}` ? 'bg-primary/5' : ''}`}
            >
              <ReviewEventLine author={entry.author} avatarUrl={entry.avatarUrl} state={entry.state} at={entry.at} url={entry.url ?? pr?.url} forge={forge} />
            </li>
          ) : (
          <li
            key={`${entry.kind}:${entry.id}`}
            data-guide-discussion-entry={entry.kind}
            data-guide-discussion-id={`${entry.kind}:${entry.id}`}
            data-bot={entry.isBot ? '' : undefined}
            className={`flex flex-col gap-1 px-4 py-2.5 transition-colors ${target === `${entry.kind}:${entry.id}` ? 'bg-primary/5' : ''}`}
          >
            <div className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
              <ForgeAuthor name={entry.author} avatarUrl={entry.avatarUrl} isBot={entry.isBot} size={18} />
              {entry.kind === 'review' && <ReviewStateBadge state={entry.state} />}
              <When at={entry.at} />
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
          )
        ))}
        {bots.length > 0 && (
          <li className="px-4 py-2">
            <BotsToggle bots={bots} shown={showBots} onToggle={() => setShowBots((b) => !b)} />
          </li>
        )}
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

/** Where a comment lives, in the narrow panel: GitHub's mark (its name on hover), or the forge's name for another. */
function ForgeMark({ forge }: { forge: string }) {
  if (forge !== 'GitHub') return <SidebarBadge>{forge}</SidebarBadge>;
  return (
    <span data-forge-mark={forge} title={`On ${forge}`} aria-label={`On ${forge}`} className="inline-flex flex-none text-muted-foreground">
      <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
      </svg>
    </span>
  );
}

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
  pr = null,
  onReveal,
}: {
  thread: PRReviewThread;
  forge: string;
  pending?: boolean;
  origin?: ForgeThreadOrigin;
  pr?: PRMetadata | null;
  onReveal?: (thread: PRReviewThread) => void;
}) {
  // One click opens the whole thread here (the first comment and every reply) and shows its line in the code.
  const [open, setOpen] = useState(false);
  const shown = thread.comments.filter((c) => !c.isMinimized);
  const first = shown[0] ?? thread.comments[0];
  if (!first) return null;
  const replies = shown.slice(1);
  const place = prThreadPlace(thread);
  const images = proxiesGitHubImages(pr);
  return (
    <div data-sidebar-forge-thread={thread.id} data-open={open ? '' : undefined} className={`${sidebarCard} ${thread.isResolved && !open ? 'opacity-60' : ''} ${open ? 'border-border' : ''}`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setOpen((o) => !o);
          if (!open) {
            onReveal?.(thread);
            scrollToForgeThread(thread.id, thread.path);
          }
        }}
        className="block w-full text-left"
      >
        <span className="mb-1 flex items-center gap-1.5 text-muted-foreground">
          {pending && !origin ? <SidebarBadge tone="pending">Pending on {forge}</SidebarBadge> : <ForgeMark forge={forge} />}
          {place && <span className="font-mono">L{place.line}</span>}
          <ForgeAuthor name={first.author} avatarUrl={first.avatarUrl} isBot={first.isBot} size={14} />
          {thread.isResolved && <span className="flex-none">· resolved</span>}
          {thread.isOutdated && <span className="flex-none">· outdated</span>}
          <When at={first.createdAt} className="ml-auto flex-none" />
        </span>
        {origin && <span className="mb-1 block"><ThreadOriginLine origin={origin} forge={forge} /></span>}
        {!open && <span className="line-clamp-2 text-[12.5px] leading-snug text-foreground/90">{firstLine(first.body)}</span>}
        {!open && replies.length > 0 && (
          <span data-forge-replies-toggle="" className="mt-1 block text-[11px] text-muted-foreground">
            {replies.length} repl{replies.length === 1 ? 'y' : 'ies'}
          </span>
        )}
      </button>
      {open && (
        <div data-forge-thread-full="" className="flex flex-col gap-2">
          <MarkdownBody prMedia authenticatedImages={images} forgejoPR={pr} markdown={visibleBody(first.body)} code={threadCodeContext(thread)} textClassName="text-[12.5px]" />
          <Reactions reactions={first.reactions} />
          {replies.length > 0 && (
            <ul data-forge-replies="" className="flex flex-col gap-2 border-l border-border pl-2">
              {replies.map((reply) => (
                <li key={reply.id} className="flex flex-col gap-0.5">
                  <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    <ForgeAuthor name={reply.author} avatarUrl={reply.avatarUrl} isBot={reply.isBot} size={14} />
                    <When at={reply.createdAt} />
                  </span>
                  <MarkdownBody prMedia authenticatedImages={images} forgejoPR={pr} markdown={visibleBody(reply.body)} code={threadCodeContext(thread)} textClassName="text-[12.5px]" />
                  <Reactions reactions={reply.reactions} />
                </li>
              ))}
            </ul>
          )}
          <span className="flex justify-end"><OpenOnForge url={first.url} forge={forge} /></span>
        </div>
      )}
    </div>
  );
}

/** A general comment or a review summary from the forge, in the sidebar's Global comments. */
/** Ask an open guide to show one of its Discussion entries: the block opens, shows every entry, and scrolls to it. */
export const GUIDE_DISCUSSION_REVEAL = 'plannotator:guide-discussion-reveal';

export function ForgeSidebarEntry({ entry, forge, prUrl, pr = null }: { entry: DiscussionEntry; forge: string; prUrl?: string; pr?: PRMetadata | null }) {
  // One click opens the whole comment here, and in an open guide the Discussion at its top, on this entry.
  const [open, setOpen] = useState(false);
  const text = firstLine(entry.body);
  const images = proxiesGitHubImages(pr);
  // A verdict with no words: one line, nothing to open.
  if (entry.kind === 'review' && !visibleBody(entry.body)) {
    return (
      <div data-sidebar-forge-entry={entry.kind} className={sidebarCard}>
        <ReviewEventLine compact author={entry.author} avatarUrl={entry.avatarUrl} state={entry.state} at={entry.at} url={entry.url ?? prUrl} forge={forge} />
      </div>
    );
  }
  return (
    <div data-sidebar-forge-entry={entry.kind} data-open={open ? '' : undefined} className={`${sidebarCard} ${open ? 'border-border' : ''}`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setOpen((o) => !o);
          if (!open && typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(GUIDE_DISCUSSION_REVEAL, { detail: { id: `${entry.kind}:${entry.id}` } }));
        }}
        className="block w-full text-left"
      >
        <span className="mb-1 flex items-center gap-1.5 text-muted-foreground">
          <ForgeMark forge={forge} />
          <ForgeAuthor name={entry.author} avatarUrl={entry.avatarUrl} isBot={entry.isBot} size={14} />
          {entry.kind === 'review' && <ReviewStateBadge state={entry.state} />}
          <When at={entry.at} className="ml-auto flex-none" />
        </span>
        {!open && text && <span className="line-clamp-2 text-[12.5px] leading-snug text-foreground/90">{text}</span>}
      </button>
      {open && visibleBody(entry.body) && (
        <div data-forge-entry-full="">
          <MarkdownBody prMedia authenticatedImages={images} forgejoPR={pr} markdown={visibleBody(entry.body)} textClassName="text-[12.5px]" />
          {entry.kind === 'comment' && <Reactions reactions={entry.reactions} className="mt-1" />}
        </div>
      )}
      {open && <span className="mt-1 flex justify-end"><OpenOnForge url={entry.url ?? prUrl} forge={forge} /></span>}
    </div>
  );
}

/** One of the person's pending comments on the forge: not submitted yet, so only they see it there. */
export function ForgeSidebarPending({ comment, forge, prUrl, onReveal }: { comment: PendingForgeComment; forge: string; prUrl?: string; onReveal?: (comment: PendingForgeComment) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div data-sidebar-forge-pending="" data-open={open ? '' : undefined} className={sidebarCard}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setOpen((o) => !o);
          if (!open) onReveal?.(comment);
        }}
        className="block w-full text-left"
      >
        <span className="mb-1 flex items-center gap-1.5 text-muted-foreground">
          <SidebarBadge tone="pending">Pending on {forge}</SidebarBadge>
          {comment.line ? <span className="font-mono">L{comment.line}</span> : <span>whole file</span>}
        </span>
        {open
          ? <span className="block whitespace-pre-wrap text-[12.5px] leading-snug text-foreground/90">{visibleBody(comment.body)}</span>
          : <span className="line-clamp-2 text-[12.5px] leading-snug text-foreground/90">{firstLine(comment.body)}</span>}
      </button>
      {open && <span className="mt-1 flex justify-end"><OpenOnForge url={prUrl ? `${prUrl}/files` : undefined} forge={forge} /></span>}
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
