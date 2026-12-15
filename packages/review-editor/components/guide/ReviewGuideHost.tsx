import React, { useCallback, useEffect, useMemo } from 'react';
import { getPlatformLabel } from '@plannotator/shared/pr-types';
import { ChapterOpenComments, chapterThreads, forgeThreadLineNotes, GuideChapterComments, GuideDiscussion } from './forgeComments';
import { GuideHostProvider, type GuideDiffRendererContext, type GuideGlobalComments, type GuideHostValue } from '@plannotator/guide-viewer/host';
import { useReviewState } from '../../dock/ReviewStateContext';
import { AllFilesCodeView, type AllFilesCodeViewProps } from '../AllFilesCodeView';
import { storage } from '@plannotator/ui/utils/storage';
import { chapterDiagramRenderer, overviewDiagramRenderer } from './overviewDiagram';
import { GuideChapterNotes } from './GuideChapterNotes';
import { GuideOverviewMedia } from './GuideOverviewMedia';
import { useNoteActions } from '../noteActions';
import type { GuideDiffRange } from '@plannotator/core/guide-notes';

/**
 * The review app's guide host: adapts ReviewState into the narrow contract the
 * packaged guide chain consumes (`@plannotator/guide-viewer/host`), and names
 * `AllFilesCodeView` as the diff renderer with the full in-app wiring
 * (annotations, staging, viewed, search, AI markers).
 *
 * This is the only place review state reaches the guide chain. The portable
 * viewer provides the same contract with a read-only renderer, so both hosts
 * render byte-identical guides (decision record D2).
 */
type InAppRendererProps = Omit<
  AllFilesCodeViewProps,
  | 'files'
  | 'fileScrollTarget'
  | 'fileOrder'
  | 'mountCollapsed'
  | 'initialScrollPosition'
  | 'onScrollPositionChange'
  | 'onFileCollapsedChange'
  | 'isActive'
  | 'allowScrollChaining'
>;

export const ReviewGuideHost: React.FC<{
  children: React.ReactNode;
  globalComments?: GuideGlobalComments;
  /** The top bar's Collapse all (GuideDiffControls): folds or opens every file card. */
  collapseAll?: GuideHostValue['collapseAll'];
  /** Each chapter's files, in guide order: its foot lists the agent's notes on them. */
  chapterFiles?: readonly (readonly string[])[];
  /** Per chapter: the files it holds only in parts, with their ranges (its notes list is cut to them). */
  chapterRanges?: readonly (ReadonlyMap<string, readonly GuideDiffRange[]>)[];
}> = ({ children, globalComments, collapseAll, chapterFiles, chapterRanges }) => {
  const state = useReviewState();

  // A chapter's notes at its foot: every note on the diff (NoteActions.notes,
  // whatever the group switches say, so a hidden group still offers "Show"),
  // falling back to the diff's list when App provides no note actions. The
  // "Everything else" card (index past the chapters) lists none.
  const noteActions = useNoteActions();
  const notesAnnotations = noteActions?.notes ?? state.allAnnotations;
  const hiddenNoteIds = noteActions?.hiddenNoteIds;
  const noteStatuses = noteActions?.statuses;
  const onNavigateToAnnotation = state.onNavigateToAnnotation;

  // What the pull request already has, read only: its review threads on their lines and at each chapter's foot, its
  // general comments and review summaries under the header. Loaded once the guide is open on a PR.
  const pr = state.prMetadata ?? null;
  const forge = pr ? getPlatformLabel(pr) : 'GitHub';
  const prContext = state.prContext;
  const fetchPRContext = state.fetchPRContext;
  useEffect(() => {
    if (pr && !prContext) fetchPRContext();
    // Once per PR: a failed read is retried from the PR panel, not in a loop here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pr?.url]);
  const threads = prContext?.reviewThreads;
  const ownThreadNotes = useMemo(() => forgeThreadLineNotes(threads, forge, pr), [threads, forge, pr]);
  // The app's, which say what of the reviewer's each thread came from; our own when a host gives none.
  const threadLineNotes = state.forgeThreadNotes ?? ownThreadNotes;
  const renderSectionFooter = useCallback(
    (index: number) => {
      const files = chapterFiles?.[index];
      if (!files) return null;
      const onFile = threads ? chapterThreads(threads, files, chapterRanges?.[index]) : [];
      return (
        <>
          <GuideChapterNotes annotations={notesAnnotations} chapterFiles={files} onReveal={onNavigateToAnnotation} hiddenNoteIds={hiddenNoteIds} statuses={noteStatuses} chapterRanges={chapterRanges?.[index]} />
          <GuideChapterComments threads={onFile} forge={forge} onReveal={state.onGuideRevealFile} />
        </>
      );
    },
    [chapterFiles, chapterRanges, notesAnnotations, onNavigateToAnnotation, hiddenNoteIds, noteStatuses, threads, forge, state.onGuideRevealFile],
  );
  const renderSectionBadge = useCallback(
    (index: number) => {
      const files = chapterFiles?.[index];
      if (!files || !threads) return null;
      return <ChapterOpenComments threads={chapterThreads(threads, files, chapterRanges?.[index])} forge={forge} />;
    },
    [chapterFiles, chapterRanges, threads, forge],
  );
  const renderDiscussion = useCallback(() => (pr ? <GuideDiscussion context={prContext} pr={pr} /> : null), [pr, prContext]);
  // The description's screenshots under the overview; a click opens one in the Artifacts panel.
  const prArtifacts = state.prArtifacts;
  const openPRArtifact = state.openPRArtifact;
  const renderOverviewMedia = useCallback(
    () => (pr ? <GuideOverviewMedia artifacts={prArtifacts} pr={pr} onOpen={openPRArtifact} /> : null),
    [pr, prArtifacts, openPRArtifact],
  );

  const getDiffRendererProps = useCallback(
    ({ focused }: GuideDiffRendererContext): InAppRendererProps => ({
      diffStyle: state.diffStyle,
      diffOverflow: state.diffOverflow,
      diffIndicators: state.diffIndicators,
      lineDiffType: state.lineDiffType,
      disableLineNumbers: state.disableLineNumbers,
      disableBackground: state.disableBackground,
      expandUnchanged: state.expandUnchanged,
      fontFamily: state.fontFamily,
      fontSize: state.fontSize,
      annotations: state.allAnnotations,
      hostLineNotes: threadLineNotes,
      lineTarget: state.guideLineTarget ?? null,
      selectedAnnotationId: state.selectedAnnotationId,
      scrollTargetAnnotation: state.scrollTargetAnnotation,
      // Only the focused card is the selection target; a shared pending
      // selection painted on every mounted card would highlight the wrong file.
      pendingSelection: focused ? state.pendingSelection : null,
      reviewBase: state.reviewBase,
      reviewSnapshotId: state.feedbackDiffContext?.snapshotId,
      onLineSelection: state.onLineSelection,
      onAddAnnotationForFile: state.onAddAnnotationForFile,
      onEditAnnotation: state.onEditAnnotation,
      onSelectAnnotation: state.onSelectAnnotation,
      onDeleteAnnotation: state.onDeleteAnnotation,
      onAddFileCommentForFile: state.onAddFileCommentForFile,
      viewedFiles: state.viewedFiles,
      onToggleViewed: state.onToggleViewed,
      showViewedControls: state.showViewedControls,
      stagedFiles: state.stagedFiles,
      onStage: state.onStage,
      canStageFiles: state.canStageFiles,
      showStageControls: state.showStageControls,
      canStagePath: state.canStagePath,
      stagingFile: state.stagingFile,
      stageError: state.stageError,
      prUrl: state.prMetadata?.url,
      prDiffScope: state.prDiffScope,
      searchQuery: state.isSearchPending ? '' : state.debouncedSearchQuery,
      searchMatches: state.searchMatches,
      activeSearchMatchId: state.activeSearchMatchId,
      activeSearchMatch: state.allFilesActiveSearchMatch,
      onCodeNavRequest: state.onCodeNavRequest,
      // F12 / ⇧F12 in a guided review: its diffs report the token under the pointer, as All changes does.
      onTokenTarget: state.onTokenTarget,
      aiAvailable: state.aiAvailable,
      onAskAIForFile: state.onAskAIForFile,
      isAILoading: state.isAILoading,
      onViewAIResponse: state.onViewAIResponse,
      aiMessages: state.aiMessages,
      onClickAIMarker: state.onClickAIMarker,
      getAIHistoryForFile: state.getAIHistoryForFile,
    }),
    [state, threadLineNotes],
  );

  const renderOverviewDiagram = useMemo(() => overviewDiagramRenderer(state.diagramEngine), [state.diagramEngine]);
  const renderChapterDiagram = useMemo(() => chapterDiagramRenderer(state.diagramEngine), [state.diagramEngine]);

  const value = useMemo<GuideHostValue<InAppRendererProps>>(
    () => ({
      files: state.files,
      DiffRenderer: AllFilesCodeView,
      getDiffRendererProps,
      revealFile: state.guideRevealFile,
      onRevealFile: state.onGuideRevealFile,
      activeSearchMatch: state.allFilesActiveSearchMatch,
      generatedFiles: state.generatedFiles,
      renderOverviewDiagram,
      renderChapterDiagram,
      // A chapter diagram's fold outlives the review server's random port (cookies, or a host's own backend).
      diagramFoldStore: storage,
      // For a content-fit box's first estimate (GuideView `fitFileHeights`): Split pairs rows.
      diffStyle: state.diffStyle === 'split' ? 'split' : 'unified',
      ...(globalComments ? { globalComments } : {}),
      ...(collapseAll ? { collapseAll } : {}),
      ...(chapterFiles ? { renderSectionFooter, renderSectionBadge } : {}),
      renderDiscussion,
      renderOverviewMedia,
    }),
    [state.files, state.diffStyle, getDiffRendererProps, state.guideRevealFile, state.onGuideRevealFile, state.allFilesActiveSearchMatch, state.generatedFiles, renderOverviewDiagram, renderChapterDiagram, globalComments, collapseAll, chapterFiles, renderSectionFooter, renderSectionBadge, renderDiscussion, renderOverviewMedia],
  );

  return <GuideHostProvider value={value}>{children}</GuideHostProvider>;
};
