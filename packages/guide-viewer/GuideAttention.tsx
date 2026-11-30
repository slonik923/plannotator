import React from 'react';
import type { GuideAttentionLevel, GuideSectionAttention } from '@plannotator/core/guide';
import { renderInlineMarkdown } from './renderInlineMarkdown';

/** The words a chapter's attention level is shown with. */
export const GUIDE_ATTENTION_LABELS: Record<GuideAttentionLevel, string> = {
  high: 'Look closely',
  normal: 'Read',
  skim: 'Skim',
};

// The same approach as code review's note kind badges: the theme's own text over a faint tint with a solid edge, so
// the words read wherever the theme's text does. Colours fall back to fixed values where a host has no note tokens.
const RED = 'var(--note-risk, oklch(0.64 0.20 25))';
const GREY = 'var(--note-other, oklch(0.62 0.01 260))';

function chipStyle(level: GuideAttentionLevel): React.CSSProperties {
  if (level === 'high') {
    return { background: `color-mix(in oklab, ${RED} 10%, transparent)`, boxShadow: `inset 3px 0 0 ${RED}, inset 0 0 0 1px color-mix(in oklab, ${RED} 45%, transparent)` };
  }
  if (level === 'normal') {
    return { background: `color-mix(in oklab, ${GREY} 8%, transparent)`, boxShadow: `inset 3px 0 0 ${GREY}, inset 0 0 0 1px color-mix(in oklab, ${GREY} 40%, transparent)` };
  }
  return { border: `1px dashed color-mix(in oklab, ${GREY} 70%, transparent)` };
}

/** "Look closely" / "Read" / "Skim": a chapter's attention as a small chip. */
export const GuideAttentionChip: React.FC<{ level: GuideAttentionLevel; className?: string }> = ({ level, className = '' }) => (
  <span
    data-guide-attention={level}
    style={chipStyle(level)}
    className={`inline-flex flex-none items-center whitespace-nowrap rounded py-px text-[10.5px] font-medium leading-tight ${
      level === 'skim' ? 'px-1.5 text-muted-foreground' : 'pl-2 pr-1.5 text-foreground'
    } ${className}`}
  >
    {GUIDE_ATTENTION_LABELS[level]}
  </span>
);

/** The chip and the author's reason, as a small card at the top of a chapter. */
export const GuideAttentionCard: React.FC<{ attention: GuideSectionAttention }> = ({ attention }) => (
  <div
    data-guide-attention-card={attention.level}
    className={`flex items-start gap-2 rounded-md border px-2.5 py-1.5 text-[12px] leading-snug ${
      attention.level === 'high' ? 'border-border/60 bg-muted/30' : 'border-border/40'
    }`}
  >
    <GuideAttentionChip level={attention.level} className="mt-px" />
    {attention.reason && (
      <span className={attention.level === 'skim' ? 'text-muted-foreground' : 'text-foreground/80'}>{renderInlineMarkdown(attention.reason)}</span>
    )}
  </div>
);
