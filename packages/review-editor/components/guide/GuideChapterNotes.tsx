import React from 'react';
import type { CodeAnnotation } from '@plannotator/ui/types';
import { configStore, useConfigValue } from '@plannotator/ui/config';
import { noteKindColor } from '@plannotator/ui/components/NoteKindBadge';
import { isNoteAnnotation, KNOWN_NOTE_KINDS, noteGroup, noteKindLabel, type NoteGroup, type NoteStatus } from '@plannotator/ui/utils/noteAnnotations';
import { NoteStatusChip } from '../NoteParts';
import { TextLinkOriginProvider } from '../TextLinks';
import { renderInlineMarkdown } from '@plannotator/guide-viewer/renderInlineMarkdown';
import type { GuideDiffRange } from '@plannotator/core/guide-notes';

export interface ChapterNoteGroup {
  /** The kind (`''` for a note with none). */
  kind: string;
  notes: CodeAnnotation[];
}

/**
 * The notes (and only notes) of one group on one chapter's files, grouped by
 * kind: known kinds first in their fixed order, then any other kind in
 * first-seen order. Inside a kind, notes keep file order then line order.
 */
export function groupChapterNotes(
  annotations: readonly CodeAnnotation[],
  chapterFiles: readonly string[],
  group?: NoteGroup,
  chapterRanges?: ReadonlyMap<string, readonly GuideDiffRange[]>,
): ChapterNoteGroup[] {
  const files = new Set(chapterFiles);
  const fileOrder = new Map(chapterFiles.map((file, i) => [file, i]));
  const notes = annotations
    .filter((a) => isNoteAnnotation(a) && files.has(a.filePath) && noteInChapterRanges(a, chapterRanges?.get(a.filePath)) && (!group || noteGroup(a) === group))
    .sort((a, b) =>
      (fileOrder.get(a.filePath) ?? 0) - (fileOrder.get(b.filePath) ?? 0) || a.lineStart - b.lineStart,
    );
  const byKind = new Map<string, CodeAnnotation[]>();
  for (const note of notes) {
    const kind = note.kind?.trim() ?? '';
    const list = byKind.get(kind);
    if (list) list.push(note);
    else byKind.set(kind, [note]);
  }
  const known = KNOWN_NOTE_KINDS.filter((kind) => byKind.has(kind));
  const others = [...byKind.keys()].filter((kind) => !(KNOWN_NOTE_KINDS as readonly string[]).includes(kind));
  return [...known, ...others].map((kind) => ({ kind, notes: byKind.get(kind)! }));
}

/**
 * A chapter that holds only parts of a file (ranges) lists only the notes inside them: a note on lines the chapter
 * holds, on its side. A note on the whole file, or on no line, belongs to every chapter that shows the file.
 */
function noteInChapterRanges(note: CodeAnnotation, ranges: readonly GuideDiffRange[] | undefined): boolean {
  if (!ranges || ranges.length === 0) return true;
  // A note on the whole file belongs to every chapter that shows the file.
  if ((note.scope ?? 'line') !== 'line' || note.lineStart <= 0) return true;
  return ranges.some((r) => r.side === note.side && note.lineStart <= r.end && note.lineEnd >= r.start);
}

function noteLocation(note: CodeAnnotation): string {
  if ((note.scope ?? 'line') !== 'line' || note.lineStart <= 0) return note.filePath;
  return note.lineEnd > note.lineStart
    ? `${note.filePath}:${note.lineStart}-${note.lineEnd}`
    : `${note.filePath}:${note.lineStart}`;
}

function firstLine(text: string | undefined): string {
  return (text ?? '').trim().split('\n', 1)[0] ?? '';
}

export type UsedByVerdict = 'code' | 'later' | 'tests' | 'self' | 'none';

const USED_BY_VERDICTS: { verdict: UsedByVerdict; label: string; dot: string }[] = [
  { verdict: 'code', label: 'used by code here', dot: 'bg-success' },
  { verdict: 'later', label: 'used by code in a later PR', dot: 'bg-primary' },
  { verdict: 'tests', label: 'only used by tests', dot: 'bg-warning' },
  { verdict: 'self', label: 'only in its own file', dot: 'bg-warning' },
  { verdict: 'none', label: 'not used', dot: 'bg-destructive' },
];

/**
 * Which verdict a "used by" note states, read from its words ("... this PR: A.tsx; tests B.test.tsx", "later PR",
 * "own file", "no callers"). Undefined when the words say none of them: the note then counts under no verdict.
 */
export function usedByVerdict(text: string | undefined): UsedByVerdict | undefined {
  const t = (text ?? '').toLowerCase();
  if (/\b(no callers|unused|not used|nothing (uses|calls)|no users)\b/.test(t)) return 'none';
  if (/\blater pr\b/.test(t)) return 'later';
  if (/\b(own file|same file|only in (its|this) file)\b/.test(t)) return 'self';
  const thisPr = /this pr:\s*([^;·]*)/.exec(t);
  if (thisPr && thisPr[1].trim() && !/^tests?\b/.test(thisPr[1].trim())) return 'code';
  if (/\btests?\b/.test(t)) return 'tests';
  return thisPr ? 'code' : undefined;
}

/** "5 used by code here", one line per verdict that occurs: the artifact's used-by summary. */
const UsedBySummary: React.FC<{ notes: readonly CodeAnnotation[] }> = ({ notes }) => {
  const counts = new Map<UsedByVerdict, number>();
  for (const note of notes) {
    const verdict = usedByVerdict(note.text);
    if (verdict) counts.set(verdict, (counts.get(verdict) ?? 0) + 1);
  }
  const rows = USED_BY_VERDICTS.filter((v) => counts.has(v.verdict));
  if (rows.length === 0) return null;
  return (
    <div data-guide-uses-sum="" className="grid gap-0.5 px-1.5 font-sans text-[13px] text-foreground">
      {rows.map((v) => (
        <span key={v.verdict} data-guide-uses-verdict={v.verdict} className="flex items-center gap-2">
          <span aria-hidden="true" className={`inline-block h-2 w-2 flex-none rounded-full ${v.dot}`} />
          <span><span className="tabular-nums">{counts.get(v.verdict)}</span> {v.label}</span>
        </span>
      ))}
    </div>
  );
};

const SECTIONS: { group: NoteGroup; title: string; noun: string; setting: 'reviewShowNotes' | 'reviewShowUsedBy' }[] = [
  { group: 'notes', title: 'Notes in this chapter', noun: 'notes', setting: 'reviewShowNotes' },
  { group: 'used-by', title: 'Used by', noun: 'used by', setting: 'reviewShowUsedBy' },
];

const NoteItem: React.FC<{ note: CodeAnnotation; hidden: boolean; onReveal: (id: string) => void; status?: NoteStatus }> = ({ note, hidden, onReveal, status }) => (
  <li className="flex min-w-0 items-center gap-1">
    {/* A row, not a button: the note's words may hold links (a symbol, a file, a PR) of their own. */}
    <div
      role="button"
      tabIndex={0}
      onClick={() => onReveal(note.id)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        onReveal(note.id);
      }}
      className={`grid w-full min-w-0 cursor-pointer grid-cols-[6.5em_minmax(0,1fr)] items-baseline gap-2 rounded-md px-1.5 py-[5px] text-left hover:bg-accent/60 ${hidden ? 'opacity-60' : ''}`}
      data-guide-chapter-note={note.id}
      title={hidden ? 'Hidden in the diff: click to show it' : noteLocation(note)}
    >
      <span data-guide-note-kind="" className="truncate font-sans text-[10.5px] font-semibold uppercase leading-[1.7] tracking-[0.04em]" style={{ color: noteKindColor(note.kind) }}>
        {noteKindLabel(note.kind)}
      </span>
      <TextLinkOriginProvider value={{ filePath: note.filePath, ...(note.lineStart > 0 ? { line: note.lineStart } : {}) }}>
        <span data-guide-note-snippet="" className="min-w-0 truncate font-sans text-[13.5px] leading-[1.45] text-foreground">{renderInlineMarkdown(firstLine(note.text))}</span>
      </TextLinkOriginProvider>
    </div>
    {status && <NoteStatusChip status={status} onReveal={onReveal} />}
  </li>
);

/**
 * The foot of a guide chapter: the agent's notes on that chapter's files, in
 * two sections, "Notes in this chapter" (grouped by kind with counts) and
 * "Used by", each with its own Hide/Show button for its group (the same
 * switches as the Diff display gear). A click on a note shows it if it was
 * hidden and reveals it in the chapter's diff. Nothing when the chapter has
 * no notes.
 */
export const GuideChapterNotes: React.FC<{
  annotations: readonly CodeAnnotation[];
  chapterFiles: readonly string[];
  onReveal: (id: string) => void;
  hiddenNoteIds?: ReadonlySet<string>;
  /** Each note's status from the comments made of it; a click on it goes to the comment. */
  statuses?: ReadonlyMap<string, NoteStatus>;
  /** A file the chapter holds only in parts: its ranges. Notes outside them are not the chapter's. */
  chapterRanges?: ReadonlyMap<string, readonly GuideDiffRange[]>;
}> = ({ annotations, chapterFiles, onReveal, hiddenNoteIds, statuses, chapterRanges }) => {
  const shown = { reviewShowNotes: useConfigValue('reviewShowNotes'), reviewShowUsedBy: useConfigValue('reviewShowUsedBy') };
  const sections = React.useMemo(
    () => SECTIONS.map((section) => ({ ...section, groups: groupChapterNotes(annotations, chapterFiles, section.group, chapterRanges) }))
      .filter((section) => section.groups.length > 0),
    [annotations, chapterFiles, chapterRanges],
  );
  if (sections.length === 0) return null;
  return (
    <div data-guide-chapter-notes="" className="flex flex-col gap-3 border-t border-border/50 pt-3 font-sans">
      {sections.map((section) => {
        const isShown = shown[section.setting];
        const count = section.groups.reduce((n, g) => n + g.notes.length, 0);
        return (
          <section key={section.group} aria-label={section.title} data-guide-chapter-notes-section={section.group} className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{section.title}</span>
              <span className="text-[11px] tabular-nums text-muted-foreground" data-guide-chapter-notes-count={section.group}>
                {isShown ? count : `${count} hidden`}
              </span>
              <button
                type="button"
                data-guide-chapter-notes-toggle={section.group}
                onClick={() => configStore.set(section.setting, !isShown)}
                className="ml-auto rounded px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {isShown ? `Hide ${section.noun}` : `Show ${section.noun}`}
              </button>
            </div>
            {isShown && section.group === 'used-by' && <UsedBySummary notes={section.groups.flatMap((g) => g.notes)} />}
            {isShown && (
              <ul className="flex flex-col" data-guide-chapter-notes-list={section.group}>
                {section.groups.flatMap((g) => g.notes).map((note) => (
                  <NoteItem key={note.id} note={note} hidden={!!hiddenNoteIds?.has(note.id)} onReveal={onReveal} status={statuses?.get(note.id)} />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
};

