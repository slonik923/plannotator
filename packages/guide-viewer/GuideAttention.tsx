import React from 'react';
import type { GuideAttentionLevel, GuideSectionAttention } from '@plannotator/core/guide';
import { renderInlineMarkdown } from './renderInlineMarkdown';

/** The words a chapter's attention level is shown with. */
export const GUIDE_ATTENTION_LABELS: Record<GuideAttentionLevel, string> = {
  high: 'Look closely',
  normal: 'Read',
  skim: 'Skim',
};

const CHIP_CLASS: Record<GuideAttentionLevel, string> = {
  high: 'bg-destructive/10 text-destructive',
  normal: 'bg-muted text-muted-foreground',
  skim: 'border border-dashed border-border text-muted-foreground',
};

/** "Look closely" / "Read" / "Skim": a chapter's attention as a filled, uppercase label (skim: dashed, no fill). */
export const GuideAttentionChip: React.FC<{ level: GuideAttentionLevel; className?: string }> = ({ level, className = '' }) => (
  <span
    data-guide-attention={level}
    className={`inline-flex flex-none items-center whitespace-nowrap rounded px-[7px] py-px font-sans text-[10.5px] font-semibold uppercase leading-[1.6] tracking-[0.03em] ${CHIP_CLASS[level]} ${className}`}
  >
    {GUIDE_ATTENTION_LABELS[level]}
  </span>
);

/** The label and the author's reason as plain muted text, no box, at the top of a chapter. */
export const GuideAttentionCard: React.FC<{ attention: GuideSectionAttention }> = ({ attention }) => (
  <div data-guide-attention-card={attention.level} className="flex items-baseline gap-2 font-sans text-[13px] leading-[1.55] text-muted-foreground">
    <GuideAttentionChip level={attention.level} />
    {attention.reason && <span className="min-w-0">{renderInlineMarkdown(attention.reason)}</span>}
  </div>
);

/**
 * A chapter's number as a step: a destructive border when it needs a close look, a soft primary fill with a tick once
 * reviewed, solid primary for the chapter being read.
 */
export const GuideStepBadge: React.FC<{ number: number; total?: number; level?: GuideAttentionLevel; reviewed?: boolean; current?: boolean }> = ({ number, total, level, reviewed = false, current = false }) => {
  const tone = current
    ? 'border-primary bg-primary text-primary-foreground'
    : reviewed
      ? 'border-primary/10 bg-primary/10 text-primary'
      : level === 'high'
        ? 'border-destructive bg-card text-destructive'
        : 'border-border bg-card text-muted-foreground';
  return (
    <span
      data-guide-step={current ? 'current' : reviewed ? 'done' : level === 'high' ? 'high' : ''}
      className={`inline-flex h-[22px] min-w-[26px] flex-none items-center justify-center gap-0.5 rounded-md border px-1.5 font-mono text-[11px] font-medium tabular-nums ${tone}`}
    >
      {reviewed && !current && <span aria-hidden="true">{'\u2713'}</span>}
      {total !== undefined ? `${number}/${total}` : String(number)}
    </span>
  );
};
