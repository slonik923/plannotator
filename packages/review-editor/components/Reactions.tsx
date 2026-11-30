import React from 'react';
import type { PRReaction } from '@plannotator/shared/pr-types';

/** GitHub's reaction contents as the emoji it shows. */
const EMOJI: Record<string, string> = {
  THUMBS_UP: '👍',
  THUMBS_DOWN: '👎',
  LAUGH: '😄',
  HOORAY: '🎉',
  CONFUSED: '😕',
  HEART: '❤️',
  ROCKET: '🚀',
  EYES: '👀',
};

export function reactionEmoji(content: string): string | null {
  return EMOJI[content] ?? null;
}

/** A comment's reactions as small emoji counts (read only). Nothing when it has none. */
export const Reactions: React.FC<{ reactions?: readonly PRReaction[]; className?: string }> = ({ reactions, className = '' }) => {
  const shown = (reactions ?? []).filter((r) => r.count > 0 && reactionEmoji(r.content));
  if (shown.length === 0) return null;
  return (
    <div data-reactions="" className={`flex flex-wrap gap-1 ${className}`}>
      {shown.map((r) => (
        <span
          key={r.content}
          data-reaction={r.content}
          title={`${r.count} ${r.content.toLowerCase().replace(/_/g, ' ')}`}
          className="inline-flex items-center gap-0.5 rounded-full border border-border/60 bg-muted/40 px-1.5 py-px text-[11px] leading-tight text-muted-foreground"
        >
          <span aria-hidden="true">{reactionEmoji(r.content)}</span>
          <span className="tabular-nums">{r.count}</span>
        </span>
      ))}
    </div>
  );
};
