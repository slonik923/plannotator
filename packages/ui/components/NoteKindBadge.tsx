import type React from 'react';
import { noteKindColorVar, noteKindLabel } from '../utils/noteAnnotations';

/** Alpha of the kind's colour behind a badge's words (checked in noteKindColors.test.ts). */
export const NOTE_BADGE_TINT = 0.06;

/**
 * The colour a kind is drawn in (`--note-<kind>`), as an inline style value.
 * Every place a kind shows (badge, hidden-note marker, "From <kind>") uses it.
 */
export function noteKindColor(kind: string | undefined): string {
  return noteKindColorVar(kind);
}

/**
 * Small pill naming a note's kind ("Risk", "Used by", …): the theme's own
 * text over a faint tint of the kind's colour, with a solid left edge and a
 * dot in that colour, so the words read on every theme and the kind shows by
 * colour too.
 */
export function NoteKindBadge({ kind, className = '' }: { kind?: string; className?: string }) {
  const color = noteKindColor(kind);
  const style: React.CSSProperties = {
    background: `color-mix(in oklab, ${color} ${Math.round(NOTE_BADGE_TINT * 100)}%, transparent)`,
    boxShadow: `inset 3px 0 0 ${color}, inset 0 0 0 1px color-mix(in oklab, ${color} 45%, transparent)`,
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded pl-2 pr-1.5 py-px text-[10px] font-medium leading-tight text-foreground ${className}`}
      style={style}
      data-note-kind={kind?.trim() || undefined}
    >
      {noteKindLabel(kind)}
    </span>
  );
}

/** A dot in a kind's colour (the hidden-note marker, the chapter list). */
export function NoteKindDot({ kind, className = '' }: { kind?: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block h-2 w-2 flex-none rounded-full ${className}`}
      style={{ background: noteKindColor(kind) }}
    />
  );
}
