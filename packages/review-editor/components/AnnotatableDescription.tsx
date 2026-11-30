import React, { useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { RenderedMarkdown } from '@plannotator/ui/components/RenderedMarkdown';
import { InlineImageTagsContext } from '@plannotator/ui/components/ImageResolverContext';
import { CommentPopover } from '@plannotator/ui/components/CommentPopover';
import { useAnnotationHighlighter } from '@plannotator/ui/hooks/useAnnotationHighlighter';
import { forgejoImageHandling, proxiesGitHubImages, resolvePRImage } from '../utils/prImage';
import { useReviewState } from '../dock/ReviewStateContext';
import { renderPRDescriptionVideo } from './PRDescriptionVideo';
import { PRMediaScope } from './PRMediaScope';
import { CodeSpanContext, CodeSpanMatchContext } from '@plannotator/ui/components/LocalLinkContext';
import { getDisplayRepo } from '@plannotator/shared/pr-types';
import { LinkedCodeSpan, useTextLinks } from './TextLinks';
import { classifyCodeSpan } from '../utils/textLinks';

const renderLinkedCodeSpan = (text: string, code: React.ReactNode) => <LinkedCodeSpan text={text}>{code}</LinkedCodeSpan>;

/**
 * The PR description, made annotatable. Mounts the shared text-anchored
 * annotation engine on the rendered markdown in **comment mode**: selecting
 * text opens the comment box directly (no toolbar / quick-labels / redline).
 * Comments are owned by App (`descriptionAnnotations`) via `ReviewStateContext`
 * and surface in the Annotations sidebar under "PR description".
 *
 * Memoized so it re-renders only when the body or its annotations change — this
 * keeps React from reconciling away the web-highlighter marks on unrelated
 * parent re-renders (they're re-applied idempotently below regardless).
 */
export const AnnotatableDescription = React.memo(function AnnotatableDescription({
  markdown,
  className,
}: {
  markdown: string;
  className?: string;
}) {
  const {
    descriptionAnnotations,
    selectedDescriptionAnnotationId,
    onAddDescriptionAnnotation,
    onSelectDescriptionAnnotation,
    onAskAIForDescription,
    prMetadata,
  } = useReviewState();
  // Only a github.com PR proxies attachment images; elsewhere every image
  // renders exactly as before (no resolver).
  const proxiedImages = proxiesGitHubImages(prMetadata);
  // A Forgejo PR's own uploads (relative `/attachments/<uuid>` links) load through
  // the same proxy. The source text is not rewritten, so annotation anchors stay put.
  const forgejo = useMemo(() => forgejoImageHandling(prMetadata), [prMetadata]);
  const resolveImage = proxiedImages ? resolvePRImage : forgejo?.resolve;

  const containerRef = useRef<HTMLDivElement>(null);

  // Links in the description (TextLinks): inline code that names a symbol or a review file, and `#1234` refs, which
  // link to the PR's platform (its repo and host); a ref to a PR of the current stack switches to it in place
  // (Cmd/Ctrl-click still opens the page).
  const textLinks = useTextLinks();
  const codeSpanMatch = useMemo(
    () => (textLinks ? (text: string) => classifyCodeSpan(text, textLinks.files) !== null : null),
    [textLinks],
  );
  const repo = prMetadata ? getDisplayRepo(prMetadata) : undefined;
  const host = useMemo(() => {
    try { return prMetadata ? new URL(prMetadata.url).host : undefined; } catch { return undefined; }
  }, [prMetadata]);
  const switchInStack = (event: React.MouseEvent) => {
    if (!textLinks || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    const anchor = (event.target as Element).closest?.('a[href]') as HTMLAnchorElement | null;
    const number = anchor && /\/(?:issues|pull|pulls|merge_requests|pull-requests)\/(\d+)\/?$/.exec(anchor.href)?.[1];
    if (!number || anchor!.textContent?.trim() !== `#${number}`) return;
    const switchTo = textLinks.prLink(Number(number))?.switchTo;
    if (!switchTo) return;
    event.preventDefault();
    event.stopPropagation();
    switchTo();
  };

  const hook = useAnnotationHighlighter({
    containerRef,
    annotations: descriptionAnnotations,
    onAddAnnotation: onAddDescriptionAnnotation,
    onSelectAnnotation: onSelectDescriptionAnnotation,
    selectedAnnotationId: selectedDescriptionAnnotationId,
    mode: 'comment',
    verifyRestoredContent: true,
  });

  // Reconcile marks off the store: apply new ones (idempotent) and remove marks
  // for annotations that were deleted (e.g. from the sidebar). Re-runs on body
  // change so highlights re-bind after the description content updates.
  const prevIdsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const ids = new Set(descriptionAnnotations.map(a => a.id));
    for (const id of prevIdsRef.current) {
      if (!ids.has(id)) hook.removeHighlight(id);
    }
    hook.applyAnnotations(descriptionAnnotations);
    prevIdsRef.current = ids;
  }, [descriptionAnnotations, markdown]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={containerRef} onClickCapture={switchInStack}>
      <PRMediaScope>
        <InlineImageTagsContext.Provider value={resolveImage !== undefined}>
          <CodeSpanContext.Provider value={codeSpanMatch ? renderLinkedCodeSpan : null}>
          <CodeSpanMatchContext.Provider value={codeSpanMatch}>
          <RenderedMarkdown
            markdown={markdown}
            className={className}
            githubRepo={repo}
            repoHost={host}
            resolveImage={resolveImage}
            renderParagraph={proxiedImages ? renderPRDescriptionVideo : undefined}
            preserveVideos
            responsiveImages
          />
          </CodeSpanMatchContext.Provider>
          </CodeSpanContext.Provider>
        </InlineImageTagsContext.Provider>
      </PRMediaScope>

      {hook.commentPopover &&
        createPortal(
          <CommentPopover
            anchorEl={hook.commentPopover.anchorEl}
            contextText={hook.commentPopover.contextText}
            initialText={hook.commentPopover.initialText}
            isGlobal={false}
            allowImages={false}
            onSubmit={hook.handleCommentSubmit}
            onClose={hook.handleCommentClose}
            onAskAI={onAskAIForDescription}
            askAIContext={{
              kind: 'selection',
              label: 'PR description',
              text: hook.commentPopover.selectedText ?? hook.commentPopover.contextText,
            }}
          />,
          document.body,
        )}
    </div>
  );
});
