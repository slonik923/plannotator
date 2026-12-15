import { createPortal } from 'react-dom';
import { alignChapterTop } from './alignChapterTop';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CodeGuideData, GuideSection } from '@plannotator/core/guide';
import type { DiffFile } from './types';
import { useGuideHost } from './host';
import { parseGuideLink } from '@plannotator/core/guide-links';
import { renderInlineMarkdown, type GuideLinkRenderer } from './renderInlineMarkdown';
import { cardForRef, pickCardKey, type GuideCardFile, type GuideRevealLine } from './cards';
import { guideFileKey } from '@plannotator/core/guide-notes';
import { GuideSectionCard } from './GuideSectionCard';
import { GuideOverview } from './GuideOverview';
import { GUIDE_EAGER_MOUNT_MAX_FILES, GuideViewportProvider } from './GuideViewportManager';
import { GuideGlobalCommentButton, GuideGlobalCommentList } from './GuideGlobalComments';
import { GuideHeading } from './GuideHeading';

interface GuideViewProps {
  guide: CodeGuideData;
  reviewed: boolean[];
  onToggleReviewed: (index: number) => void;
  /** False: the chapters take no "Reviewed" tick (the Inbox's walkthrough: nothing to review). Default true. */
  showReviewed?: boolean;
  /** e.g. "Claude" / "Codex" — omitted when the generating job/engine is unknown. */
  engineLabel?: string;
  focusedFile: string | null;
  onFocusFile: (filePath: string) => void;
  /** Launch a fresh guide when a persisted guide no longer matches this branch. */
  onRegenerate?: () => void;
  /** Extra provenance line under the counts (portable exports: repo, PR link, changeset). */
  sourceLine?: React.ReactNode;
  /** Host-provided controls rendered top-right of the header (in-app: the export button). */
  headerActions?: React.ReactNode;
  /**
   * Drawn under the host's own title (the Inbox's PR review names the PR in its header): no heading block (title,
   * counts, source line) and the host's 16px page margins, so the width goes to the code.
   */
  bare?: boolean;
  /** Bare: draw the actions (Global comment, `headerActions`) in this element of the host's, not on a row of their own. */
  actionsHost?: HTMLElement | null;
  /**
   * Drawn under a host's top bar that names the review and lists its chapters (the Inbox's review): the heading reads
   * like a thread's (GuideHeading), with the review's actions on its title's line. Default off: the heading as before.
   */
  threadHeading?: boolean;
  /**
   * Each file's box as tall as its diff (an estimate from the hunks' rows, then the height the renderer reports;
   * capped as before). Opt-in for a host whose renderer reports it (the Inbox's AllFilesCodeView). Default: on in
   * `bare`, off otherwise (the fixed estimate the review app, guides.show and VS Code use).
   */
  fitFileHeights?: boolean;
  /** Given the guide's root element, for a host's own listeners on it (the Inbox's link hover cards). */
  rootRef?: React.RefObject<HTMLDivElement | null>;
}

export interface ResolvedGuideSections {
  sectionFiles: GuideCardFile[][];
  unplacedFiles: DiffFile[];
}

/** Resolve guide refs against the current patch while preserving generated
 * order. A file without ranges is placed once (first placement wins globally);
 * a ref with ranges is its own card, cut to the hunks its ranges touch, and a
 * file may have several of them. Stale refs remain in chapter chips but are
 * omitted from CodeView items. */
export function resolveGuideSectionFiles(guide: CodeGuideData, files: DiffFile[]): ResolvedGuideSections {
  const filesByPath = new Map(files.map((file) => [file.path, file]));
  const seen = new Set<string>();
  // A file placed whole cannot also be placed in parts, nor the reverse; the same part is placed once.
  const placedWhole = new Set<string>();
  const placedParts = new Set<string>();
  const sectionFiles = guide.sections.map((section) => {
    const resolved: GuideCardFile[] = [];
    for (const ref of section.diffs) {
      const key = guideFileKey(ref.file, ref.ranges);
      if (ref.ranges && ref.ranges.length > 0) {
        if (placedWhole.has(ref.file) || placedParts.has(key)) continue;
        placedParts.add(key);
      } else {
        if (placedWhole.has(ref.file) || [...placedParts].some((placed) => placed.startsWith(`${ref.file}#`))) continue;
        placedWhole.add(ref.file);
      }
      seen.add(ref.file);
      const file = filesByPath.get(ref.file);
      if (file) resolved.push(cardForRef(file, ref));
    }
    return resolved;
  });

  const unplacedFiles: DiffFile[] = [];
  for (const filePath of guide.unplacedFiles ?? []) {
    if (seen.has(filePath)) continue;
    seen.add(filePath);
    const file = filesByPath.get(filePath);
    if (file) unplacedFiles.push(file);
  }

  return { sectionFiles, unplacedFiles };
}

/**
 * Generated guide with the original vertical chapter/file-card layout. Every
 * lightweight file shell stays in document flow while GuideViewportProvider
 * bounds the mounted one-file Pierre CodeViews across all chapters.
 */
export const GuideView: React.FC<GuideViewProps> = ({
  guide,
  reviewed,
  onToggleReviewed,
  showReviewed = true,
  engineLabel,
  focusedFile,
  onFocusFile,
  onRegenerate,
  sourceLine,
  headerActions,
  actionsHost,
  bare = false,
  threadHeading = false,
  fitFileHeights,
  rootRef,
}) => {
  const fit = fitFileHeights ?? bare;
  const host = useGuideHost();
  const overviewFigure = host.renderOverviewFigure?.() ?? null;
  const headActions = threadHeading ? (host.renderHeadActions?.() ?? null) : null;
  const addGlobalComment = host.globalComments?.onAdd;
  const resolved = useMemo(() => resolveGuideSectionFiles(guide, host.files), [guide, host.files]);
  // Only the guide's own files register shells; in-app the review may hold many more.
  const guideFileCount = resolved.sectionFiles.reduce((n, files) => n + files.length, 0) + resolved.unplacedFiles.length;
  const hasUnplaced = (guide.unplacedFiles?.length ?? 0) > 0;
  // The header counts sections, so the cards do too: "Everything else" is unnumbered.
  const cardTotal = guide.sections.length;
  const reviewedCount = reviewed.filter(Boolean).length;
  const effectiveFocusedFile = focusedFile
    ?? resolved.sectionFiles.find((files) => files.length > 0)?.[0]?.path
    ?? resolved.unplacedFiles[0]?.path
    ?? null;

  const localRevealTokenRef = useRef(0);
  const [localRevealTarget, setLocalRevealTarget] = useState<{ filePath: string; line?: GuideRevealLine; token: number } | null>(null);
  // A host-owned reveal comes back as a path and a token; the line this chain asked for rides along here.
  const pendingLineRef = useRef<{ filePath: string; line: GuideRevealLine } | null>(null);
  const baseRevealTarget = host.revealFile
    ? { filePath: host.revealFile.path, token: host.revealFile.token, line: host.revealFile.line }
    : null;
  const revealBase = baseRevealTarget ?? localRevealTarget;
  const allCards = useMemo(() => [...resolved.sectionFiles.flat(), ...resolved.unplacedFiles] as GuideCardFile[], [resolved]);
  // The card a reveal goes to: a file that several chapters hold opens in the one whose ranges contain the line.
  const revealTarget = useMemo(() => {
    if (!revealBase) return null;
    const pending = pendingLineRef.current;
    const line = revealBase.line ?? (pending?.filePath === revealBase.filePath ? pending.line : undefined);
    const cardKey = pickCardKey(allCards.filter((card) => card.path === revealBase.filePath), line);
    return { filePath: revealBase.filePath, token: revealBase.token, ...(cardKey ? { cardKey } : {}) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealBase?.filePath, revealBase?.token, allCards]);

  useEffect(() => {
    if (!revealTarget) return;
    onFocusFile(revealTarget.filePath);
    // Token identifies a navigation event; callback identity must not replay it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealTarget?.filePath, revealTarget?.token]);

  const handleRequestReveal = useCallback(
    (filePath: string, line?: GuideRevealLine) => {
      onFocusFile(filePath);
      pendingLineRef.current = line ? { filePath, line } : null;
      if (host.onRevealFile) {
        host.onRevealFile(filePath, line);
      } else {
        localRevealTokenRef.current += 1;
        setLocalRevealTarget({ filePath, ...(line ? { line } : {}), token: localRevealTokenRef.current });
      }
    },
    [onFocusFile, host.onRevealFile],
  );

  // Search results are global to the review, but an offscreen guide file has no
  // CodeView to receive the active match. Route each match change through the
  // same reveal channel as outline/sidebar jumps so its chapter opens, its shell
  // mounts, and the target viewer becomes active before line navigation runs.
  const activeSearchMatch = host.activeSearchMatch;
  useEffect(() => {
    if (!activeSearchMatch) return;
    handleRequestReveal(activeSearchMatch.filePath);
  }, [activeSearchMatch?.id, activeSearchMatch?.filePath, handleRequestReveal]);

  // Guide links (overview and chapter prose): `chapter:N` jumps to that
  // chapter; `code:path` jumps to that file's diff when the guide shows it.
  // Everything else (symbols, files outside the guide) stays plain text: the
  // chain has no language server and no file to open outside the change.
  const guideFilePaths = useMemo(
    () => new Set([...resolved.sectionFiles.flat(), ...resolved.unplacedFiles].map((file) => file.path)),
    [resolved],
  );
  const viewRef = useRef<HTMLDivElement>(null);
  const jumpToChapter = useCallback(
    (index: number) => {
      const first = resolved.sectionFiles[index]?.[0];
      if (first) {
        const start = first.ranges?.[0];
        handleRequestReveal(first.path, start ? { side: start.side, line: start.start } : undefined);
        return;
      }
      viewRef.current?.querySelector(`[data-guide-section="${index}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    },
    [resolved, handleRequestReveal],
  );
  // Marking a chapter reviewed folds it, and its files go with it: bring the next chapter still to read (else the
  // next one) to the top of the scroller. scrollIntoView picks the scrolling ancestor itself, so it is right
  // whether the page or the guide's own box scrolls (fitFileHeights). Un-ticking moves nothing.
  const handleToggleReviewed = useCallback(
    (index: number) => {
      const marking = !reviewed[index];
      onToggleReviewed(index);
      if (!marking || typeof requestAnimationFrame !== 'function') return;
      const count = guide.sections.length;
      let target = index + 1;
      for (let i = 1; i < count; i += 1) {
        const candidate = (index + i) % count;
        if (!reviewed[candidate]) {
          target = candidate;
          break;
        }
      }
      if (target >= count || target === index) return;
      // Two frames: the fold has rendered. The layout keeps moving after that (alignChapterTop holds the chapter).
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          const el = viewRef.current?.querySelector(`[data-guide-section="${target}"]`);
          if (el) alignChapterTop(el);
        }),
      );
    },
    [reviewed, onToggleReviewed, guide.sections.length],
  );
  const renderLink = useCallback<GuideLinkRenderer>(
    (href, label, key) => {
      const parsed = parseGuideLink(href);
      if (!parsed?.ok) return host.renderLink?.(href, label, key) ?? null;
      const link = parsed.link;
      let onClick: (() => void) | null = null;
      if (link.kind === 'chapter' && link.chapter <= guide.sections.length) onClick = () => jumpToChapter(link.chapter - 1);
      if (link.kind === 'code' && guideFilePaths.has(link.path)) onClick = () => handleRequestReveal(link.path);
      if (!onClick) return host.renderLink?.(href, label, key) ?? null;
      return (
        <button
          key={key}
          type="button"
          onClick={onClick}
          data-guide-link={href}
          title={link.kind === 'chapter' ? `Go to chapter ${link.chapter}` : `Go to ${link.kind === 'code' ? link.path : ''}`}
          className="text-primary underline-offset-2 hover:underline"
        >
          {label}
        </button>
      );
    },
    [guide.sections.length, guideFilePaths, jumpToChapter, handleRequestReveal, host.renderLink],
  );

  const unplacedSection = useMemo<GuideSection | null>(
    () =>
      hasUnplaced
        ? {
            title: 'Everything else',
            overview: "Changed files the guide didn't place into a section — shown so nothing is silently left out.",
            diffs: (guide.unplacedFiles ?? []).map((file) => ({ file })),
          }
        : null,
    [guide.unplacedFiles, hasUnplaced],
  );

  // The thread's heading holds the actions itself, on its title's line.
  const actions = !threadHeading && (headerActions || addGlobalComment) ? (
    <>
      {addGlobalComment && <GuideGlobalCommentButton onAdd={addGlobalComment} />}
      {headerActions}
    </>
  ) : null;
  // The first card drawn: the first section, or "Everything else" when the guide has none.
  const firstCardIndex = guide.sections.length > 0 ? 0 : unplacedSection ? guide.sections.length : -1;
  const firstCardTab = bare && firstCardIndex >= 0 ? host.renderSectionTab?.(firstCardIndex, { folded: false, diffs: 1, title: '' }) : null;
  const actionsOnTab = !!actions && !actionsHost && firstCardTab !== null && firstCardTab !== undefined && firstCardTab !== false;

  return (
    <GuideViewportProvider className={threadHeading ? 'gv-guide' : bare ? 'w-full px-4 pt-3.5 pb-6' : 'w-full px-3 py-5 sm:px-6 sm:py-6 lg:px-10 lg:py-8'} eager={guideFileCount <= GUIDE_EAGER_MOUNT_MAX_FILES} rootRef={rootRef}>
      {/* Header actions sit in a row above the title on narrow screens and float beside it from md up (desktop unchanged). */}
      {/* The host's global comments add their button to the same row, ahead of the host's own controls. Bare (no title
          to float beside), the row stays above the content at every width. */}
      {/* Bare, with a tab on the first card (the Inbox's Split | Unified), the actions sit on the tab's row instead. */}
      {actions && !actionsOnTab && actionsHost && createPortal(actions, actionsHost)}
      {actions && !actionsOnTab && !actionsHost && (
        <div className={bare ? 'mb-3 flex items-center justify-end gap-2' : 'mb-3 flex items-center justify-end gap-2 md:float-right md:mb-0 md:ml-6'}>
          {actions}
        </div>
      )}
      {threadHeading && (
        <GuideHeading
          title={guide.intent}
          facts={[
            ...(engineLabel ? `Written by ${engineLabel}`.split(' · ') : []),
            ...(guide.moved ? ['Generated on a different version of this branch'] : []),
            ...(typeof sourceLine === 'string' ? sourceLine.split(' · ').filter(Boolean) : sourceLine ? [sourceLine] : []),
          ]}
          actions={
            (headActions || headerActions || addGlobalComment) && (
              <>
                {headActions}
                {headerActions}
                {addGlobalComment && <GuideGlobalCommentButton onAdd={addGlobalComment} />}
              </>
            )
          }
        />
      )}
      {!bare && !threadHeading && <div className="max-w-[72ch]">
        <h1 className="text-[22px] font-semibold tracking-tight text-foreground [text-wrap:balance]">{guide.title}</h1>
        {guide.intent && (
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{renderInlineMarkdown(guide.intent)}</p>
        )}
        <p className="mt-2 flex items-center gap-1.5 font-mono text-[11px] text-muted-foreground/60">
          <span>
            {guide.sections.length} section{guide.sections.length !== 1 ? 's' : ''}
            {showReviewed && reviewedCount > 0 && ` · ${reviewedCount}/${guide.sections.length} reviewed`}
            {engineLabel && ` · generated by ${engineLabel}`}
          </span>
          {guide.saved && (
            <span
              className="rounded border border-border/50 bg-muted/40 px-1.5 py-px text-[10px] text-muted-foreground"
              title="This guide is persisted and will be available the next time this review opens"
            >
              Saved
            </span>
          )}
        </p>
        {sourceLine && (
          <p className="mt-1.5 font-mono text-[11px] text-muted-foreground/60">{sourceLine}</p>
        )}
        {guide.moved && (
          <p className="mt-1.5 font-mono text-[11px] text-muted-foreground/50">
            Generated on a different version of this branch
            {onRegenerate && (
              <>
                {' · '}
                <button
                  type="button"
                  onClick={onRegenerate}
                  className="underline-offset-2 hover:text-foreground hover:underline"
                >
                  Regenerate
                </button>
              </>
            )}
          </p>
        )}
      </div>}

      {host.globalComments && <GuideGlobalCommentList globalComments={host.globalComments} />}
      {host.renderDiscussion?.()}

      {guide.overview && <GuideOverview overview={guide.overview} renderLink={renderLink} plain={threadHeading} />}
      {!guide.overview?.diagram && overviewFigure}
      {host.renderOverviewMedia?.()}

      <div ref={viewRef} className={threadHeading ? 'gv-chapters' : bare ? 'space-y-4' : 'mt-6 space-y-4'}>
        {guide.sections.map((section, index) => (
          <GuideSectionCard
            key={`${section.title}:${index}`}
            section={section}
            files={resolved.sectionFiles[index] ?? []}
            index={index}
            total={cardTotal}
            reviewed={!!reviewed[index]}
            showReviewed={showReviewed}
            onToggleReviewed={() => handleToggleReviewed(index)}
            focusedFile={effectiveFocusedFile}
            revealTarget={revealTarget}
            onActivate={onFocusFile}
            onRequestReveal={handleRequestReveal}
            renderLink={renderLink}
            fitFileHeights={fit}
            {...(actionsOnTab && index === 0 ? { tabLead: actions } : {})}
          />
        ))}

        {unplacedSection && (
          <GuideSectionCard
            section={unplacedSection}
            files={resolved.unplacedFiles}
            index={guide.sections.length}
            total={cardTotal}
            showReviewed={false}
            numbered={false}
            focusedFile={effectiveFocusedFile}
            revealTarget={revealTarget}
            onActivate={onFocusFile}
            onRequestReveal={handleRequestReveal}
            fitFileHeights={fit}
            {...(actionsOnTab && firstCardIndex === guide.sections.length ? { tabLead: actions } : {})}
          />
        )}
      </div>
    </GuideViewportProvider>
  );
};
