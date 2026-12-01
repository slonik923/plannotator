import React from 'react';
import { ClampedCommentBody } from './ClampedCommentBody';
import { SEVERITY_STYLES, DiffAnnotationMetadata } from '@plannotator/ui/types';
import { SuggestionBlock } from './SuggestionBlock';
import { hasSuggestion } from '@plannotator/ui/utils/suggestionRemoval';
import { CommentMeta } from './CommentMeta';
import { CommentActions } from './CommentActions';
import { renderInlineMarkdown } from '../utils/renderInlineMarkdown';
import { isAgentGeneratedFinding } from '../utils/explainFinding';
import { noteKindColor } from '@plannotator/ui/components/NoteKindBadge';
import { isAwaitingWording, noteWording } from '@plannotator/ui/utils/noteAnnotations';
import { useNoteActions } from './noteActions';
import { TextLinkOriginProvider } from './TextLinks';
import { CommentFromNoteMeta, CompactNoteRow, HiddenNoteMarker } from './NoteParts';

interface InlineAnnotationProps {
  metadata: DiffAnnotationMetadata;
  /** The annotated file; a suggestion is coloured as the diff colours it. */
  filePath?: string;
  isSelected?: boolean;
  onSelect: (id: string) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onExplain?: (id: string) => void;
  agentFindingSources?: ReadonlySet<string>;
  explainDisabled?: boolean;
}

/** Renders a single annotation comment inside the diff view */
export const InlineAnnotation: React.FC<InlineAnnotationProps> = ({
  metadata,
  filePath,
  isSelected = false,
  onSelect,
  onEdit,
  onDelete,
  onExplain,
  agentFindingSources,
  explainDisabled = false,
}) => {
  const severity = metadata.severity ? SEVERITY_STYLES[metadata.severity] : null;
  const isNote = metadata.type === 'note';
  const noteActions = useNoteActions();

  // A note the reviewer hid one by one: a compact marker in its place.
  if (isNote && metadata.noteCollapsed && noteActions) {
    return <HiddenNoteMarker id={metadata.annotationId} kind={metadata.noteKind} text={metadata.text} onShow={noteActions.showNote} />;
  }

  // An agent's note: a compact row (kind in a narrow left column, the words beside it); its actions float on hover.
  if (isNote) {
    const status = noteActions?.statuses.get(metadata.annotationId);
    return (
      <TextLinkOriginProvider value={filePath ? { filePath, line: metadata.line } : null}>
      <CompactNoteRow
        id={metadata.annotationId}
        kind={metadata.noteKind}
        text={metadata.text}
        postedAt={metadata.postedAt}
        status={status}
        selected={isSelected}
        onSelect={onSelect}
        onComment={() => onEdit(metadata.annotationId)}
        onHide={noteActions ? () => noteActions.hideNote(metadata.annotationId) : undefined}
        onReveal={noteActions?.revealAnnotation}
      >
        {metadata.reasoning && (
          <div className="review-comment-reasoning mt-1 text-xs leading-relaxed text-muted-foreground/60">{metadata.reasoning}</div>
        )}
        {metadata.suggestedCode && (
          <div className="mt-2">
            <SuggestionBlock code={metadata.suggestedCode} originalCode={metadata.originalCode} filePath={filePath} />
          </div>
        )}
      </CompactNoteRow>
      </TextLinkOriginProvider>
    );
  }

  const waiting = isAwaitingWording({ type: metadata.type, fromNote: metadata.fromNote, text: metadata.text, forClaude: metadata.forClaude });

  return (
    <TextLinkOriginProvider value={filePath ? { filePath, line: metadata.line } : null}>
    <div
      className={`review-comment group${isSelected ? ' is-selected' : ''}`}
      data-annotation-id={metadata.annotationId}
      onClick={() => onSelect(metadata.annotationId)}
    >
      <div className="flex items-start gap-1">
      <div className="min-w-0 flex-1">
      <CommentMeta
        leading={
          <>
            {metadata.postedAt && (
              <span data-comment-posted="" className="flex-none rounded-full border border-border px-1.5 text-[10px] text-muted-foreground" title="Posted to the pull request">Posted</span>
            )}
            {severity && (
              <span className={`w-2 h-2 rounded-full flex-shrink-0 ${severity.dot}`} title={severity.label} />
            )}
          </>
        }
        conventionalLabel={metadata.conventionalLabel}
        decorations={metadata.decorations}
        reviewProfileLabel={metadata.reviewProfileLabel}
        source={metadata.source}
        author={metadata.author}
        createdAt={metadata.createdAt}
      />
      </div>
      </div>
      <CommentFromNoteMeta fromNote={metadata.fromNote} forClaude={metadata.forClaude} waiting={waiting} wording={noteWording({ type: metadata.type, fromNote: metadata.fromNote, text: metadata.text, forClaude: metadata.forClaude, source: metadata.source })} forgeState={metadata.forgeState} onAskClaude={waiting && noteActions?.askClaude ? () => noteActions.askClaude!(metadata.annotationId) : undefined} />
      {metadata.text && (
        <ClampedCommentBody className="review-comment-body">{renderInlineMarkdown(metadata.text)}</ClampedCommentBody>
      )}
      {metadata.reasoning && (
        <div className="review-comment-reasoning text-xs text-muted-foreground/60 leading-relaxed mt-1.5">
          {metadata.reasoning}
        </div>
      )}
      {hasSuggestion(metadata) && (
        <div className="mt-2">
          <SuggestionBlock code={metadata.suggestedCode ?? ''} originalCode={metadata.originalCode} filePath={filePath} />
        </div>
      )}
      <CommentActions
        onEdit={() => onEdit(metadata.annotationId)}
        onExplain={isAgentGeneratedFinding(metadata, agentFindingSources) && onExplain
          ? () => onExplain(metadata.annotationId)
          : undefined}
        explainDisabled={explainDisabled}
        copyText={metadata.copyText}
        onDelete={() => onDelete(metadata.annotationId)}
        selected={isSelected}
      />
    </div>
    </TextLinkOriginProvider>
  );
};
