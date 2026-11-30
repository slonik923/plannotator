/**
 * Notes a guided review's author pins to lines of a file it places
 * (`sections[].diffs[].notes`, guide snapshot version 4; approval
 * "inbox-context-notes"): the note's shape, its read and its hunk check.
 * Browser-safe and free of the Inbox, so the guide format (and the Pi
 * extension, which vendors it) can read version 4.
 */

import { isLineRangeInPatch, parseDiffToFiles, type DiffLineRange } from "./diff-files";

/** A side of a diff a note sits on: added and unchanged lines are `new`, removed lines `old`. */
export type InboxNoteSide = "new" | "old";

/** One note the guided review's author pins to lines of a file it places (`sections[].diffs[].notes`). */
export interface GuideDiffNote {
  /** First and last line, numbered as the patch's hunk headers number that side. */
  lineStart: number;
  lineEnd: number;
  /** Absent: `new`. */
  side?: InboxNoteSide;
  /** One or two plain sentences. */
  text: string;
}

/** The longest note a guide or a message may carry, in characters. */
export const INBOX_NOTE_TEXT_MAX = 1000;
/** The most notes one file of a guide may carry. */
export const GUIDE_NOTES_PER_FILE_MAX = 20;

/** Whether lines `start`–`end` of one side sit inside one hunk of a file's patch. */
export function inboxLinesInOneHunk(filePatch: string, side: InboxNoteSide, start: number, end: number): boolean {
  return isLineRangeInPatch(filePatch, start, end, side);
}

/** "line 5", "lines 16–18", "removed lines 4–6": how a note's place reads in a refusal or a link. */
export function inboxNoteLinesWord(side: InboxNoteSide, start: number, end: number): string {
  const range = start === end ? `line ${start}` : `lines ${start}–${end}`;
  return side === "old" ? `removed ${range}` : range;
}

/**
 * Reads one diff reference's `notes` as an agent sent them. Problems are
 * returned in words that name the note (`sections[1].diffs[0].notes[2]`);
 * a note is kept only when it has none.
 */
export function readGuideDiffNotes(input: unknown, path: string): { notes: GuideDiffNote[]; problems: string[] } {
  const problems: string[] = [];
  const notes: GuideDiffNote[] = [];
  if (input === undefined) return { notes, problems };
  if (!Array.isArray(input)) return { notes, problems: [`${path} must be an array of { lineStart, lineEnd, side?, text }.`] };
  if (input.length > GUIDE_NOTES_PER_FILE_MAX) problems.push(`${path} has ${input.length} notes; one file takes at most ${GUIDE_NOTES_PER_FILE_MAX}.`);
  input.forEach((raw, k) => {
    const at = `${path}[${k}]`;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      problems.push(`${at} must be { lineStart, lineEnd, side?, text }.`);
      return;
    }
    const n = raw as Record<string, unknown>;
    const unknown = Object.keys(n).filter((key) => !["lineStart", "lineEnd", "side", "text"].includes(key));
    if (unknown.length > 0) problems.push(`${at} has ${unknown.join(", ")}, which is not a field (lineStart, lineEnd, side, text).`);
    const start = n.lineStart;
    const end = n.lineEnd ?? n.lineStart;
    if (typeof start !== "number" || !Number.isSafeInteger(start) || start < 1) problems.push(`${at}.lineStart must be a line number (1 or more).`);
    if (typeof end !== "number" || !Number.isSafeInteger(end) || (typeof start === "number" && end < start)) problems.push(`${at}.lineEnd must be a line number, not before lineStart.`);
    if (n.side !== undefined && n.side !== "new" && n.side !== "old") problems.push(`${at}.side must be "new" or "old".`);
    const text = typeof n.text === "string" ? n.text.trim() : "";
    if (!text) problems.push(`${at}.text must be one or two sentences.`);
    else if (text.length > INBOX_NOTE_TEXT_MAX) problems.push(`${at}.text is ${text.length} characters; a note takes at most ${INBOX_NOTE_TEXT_MAX}.`);
    if (problems.some((p) => p.startsWith(at))) return;
    notes.push({ lineStart: start as number, lineEnd: end as number, ...(n.side === "old" ? { side: "old" as const } : {}), text });
  });
  return { notes, problems };
}

/** The parts of a guide `checkGuideNotes` reads. */
export interface GuideNotesInput {
  sections: readonly { diffs: readonly { file: string; notes?: readonly GuideDiffNote[] }[] }[];
}

/**
 * What is wrong with a guide's notes against its patch: each note must sit
 * inside one hunk of its file, on the side it names. Empty when nothing is.
 * Each problem names the note and its lines.
 */
export function checkGuideNotes(guide: GuideNotesInput, rawPatch: string): string[] {
  const files = new Map(parseDiffToFiles(rawPatch).map((file) => [file.path, file.patch] as const));
  const problems: string[] = [];
  guide.sections.forEach((section, i) => {
    section.diffs.forEach((ref, j) => {
      (ref.notes ?? []).forEach((note, k) => {
        const side = note.side ?? "new";
        const patch = files.get(ref.file);
        if (patch === undefined || !inboxLinesInOneHunk(patch, side, note.lineStart, note.lineEnd)) {
          problems.push(
            `sections[${i}].diffs[${j}].notes[${k}] (${ref.file}, ${inboxNoteLinesWord(side, note.lineStart, note.lineEnd)}) is not inside one hunk of that file: use the line numbers of the patch's hunk headers${side === "new" ? ', and side "old" for removed lines' : ""}.`,
          );
        }
      });
    });
  });
  return problems;
}

/** Whether a guide carries any note (it is then snapshot version 4). */
export function guideHasNotes(guide: GuideNotesInput): boolean {
  return guide.sections.some((section) => section.diffs.some((ref) => (ref.notes?.length ?? 0) > 0));
}

/**
 * A chapter's hold on part of a file (`sections[].diffs[].ranges`, guide snapshot version 6): lines `start`–`end` of
 * one side, inclusive, inside one hunk. A diff reference without ranges is the whole file.
 */
export type GuideDiffRange = DiffLineRange;

/** The most ranges one diff reference may carry. */
export const GUIDE_RANGES_PER_REF_MAX = 20;

/** Reads one diff reference's `ranges` as an author sent them: shape only (the hunk check is `checkGuideRanges`). */
export function readGuideDiffRanges(input: unknown, path: string): { ranges: GuideDiffRange[]; problems: string[] } {
  const ranges: GuideDiffRange[] = [];
  const problems: string[] = [];
  if (input === undefined) return { ranges, problems };
  if (!Array.isArray(input) || input.length === 0) return { ranges, problems: [`${path} must be a non-empty array of { side, start, end }.`] };
  if (input.length > GUIDE_RANGES_PER_REF_MAX) problems.push(`${path} has ${input.length} ranges; one reference takes at most ${GUIDE_RANGES_PER_REF_MAX}.`);
  input.forEach((raw, k) => {
    const at = `${path}[${k}]`;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return void problems.push(`${at} must be { side, start, end }.`);
    const r = raw as Record<string, unknown>;
    const unknown = Object.keys(r).filter((key) => !["side", "start", "end"].includes(key));
    if (unknown.length > 0) problems.push(`${at} has ${unknown.join(", ")}, which is not a field (side, start, end).`);
    if (r.side !== "new" && r.side !== "old") problems.push(`${at}.side must be "new" or "old".`);
    const start = r.start;
    const end = r.end;
    if (typeof start !== "number" || !Number.isSafeInteger(start) || start < 1) problems.push(`${at}.start must be a line number (1 or more).`);
    if (typeof end !== "number" || !Number.isSafeInteger(end) || (typeof start === "number" && end < start)) problems.push(`${at}.end must be a line number, not before start.`);
    if (problems.some((p) => p.startsWith(at))) return;
    ranges.push({ side: r.side as "new" | "old", start: start as number, end: end as number });
  });
  return { ranges, problems };
}

function rangesOverlap(a: readonly GuideDiffRange[], b: readonly GuideDiffRange[]): boolean {
  return a.some((x) => b.some((y) => x.side === y.side && x.start <= y.end && y.start <= x.end));
}

/** The parts of a guide `checkGuideRanges` reads. */
export interface GuideRangesInput {
  sections: readonly { diffs: readonly { file: string; ranges?: readonly GuideDiffRange[] }[] }[];
}

/**
 * What is wrong with a guide's ranges against its patch: each range sits inside one hunk of its file, ranges of one
 * file never overlap (across chapters too), and a reference without ranges (the whole file) is the file's only one.
 * Empty when nothing is.
 */
export function checkGuideRanges(guide: GuideRangesInput, rawPatch: string): string[] {
  const files = new Map(parseDiffToFiles(rawPatch).map((file) => [file.path, file.patch] as const));
  const problems: string[] = [];
  const placed = new Map<string, { where: string; ranges: readonly GuideDiffRange[] | undefined }[]>();
  guide.sections.forEach((section, i) => {
    section.diffs.forEach((ref, j) => {
      const where = `sections[${i}].diffs[${j}]`;
      const patch = files.get(ref.file);
      for (const [k, range] of (ref.ranges ?? []).entries()) {
        if (patch === undefined || !inboxLinesInOneHunk(patch, range.side, range.start, range.end)) {
          problems.push(
            `${where}.ranges[${k}] (${ref.file}, ${inboxNoteLinesWord(range.side, range.start, range.end)}) is not inside one hunk of that file: use the line numbers of the patch's hunk headers${range.side === "new" ? ', and side "old" for removed lines' : ""}.`,
          );
        }
      }
      const before = placed.get(ref.file) ?? [];
      const clash = before.find((other) => other.ranges === undefined || ref.ranges === undefined || rangesOverlap(other.ranges, ref.ranges));
      if (clash) {
        problems.push(
          ref.ranges !== undefined && clash.ranges !== undefined
            ? `${where} (${ref.file}) has ranges that overlap ${clash.where}: chapters that share a file must hold different lines.`
            : `${where} (${ref.file}) is also placed at ${clash.where}; a file without ranges is the whole file and may be placed only once, so give every placement of it ranges.`,
        );
      }
      placed.set(ref.file, [...before, { where, ranges: ref.ranges }]);
    });
  });
  return problems;
}

/** "L12–48", "L7", "removed L4–6", joined by ", ": how a ranged reference's lines read on a chip. */
export function guideRangesLabel(ranges: readonly GuideDiffRange[]): string {
  return ranges
    .map((r) => `${r.side === "old" ? "removed " : ""}L${r.start === r.end ? r.start : `${r.start}–${r.end}`}`)
    .join(", ");
}

/** The ranges in the room of a file chip: one range as `guideRangesLabel` writes it; several as the first and a
 *  count of the rest ("L12–48 +3"). The whole list goes in the chip's title. */
export function guideRangesShortLabel(ranges: readonly GuideDiffRange[]): string {
  if (ranges.length <= 1) return guideRangesLabel(ranges);
  return `${guideRangesLabel(ranges.slice(0, 1))} +${ranges.length - 1}`;
}

/** What tells one placement of a file from another: the path alone for a whole file, else path plus its ranges. */
export function guideFileKey(file: string, ranges?: readonly GuideDiffRange[]): string {
  return ranges && ranges.length > 0 ? `${file}#${ranges.map((r) => `${r.side}:${r.start}-${r.end}`).join(",")}` : file;
}

/** Whether a line of one side sits in any of the ranges (no ranges: the whole file, so always). */
export function guideRangesContain(ranges: readonly GuideDiffRange[] | undefined, side: "old" | "new", line: number): boolean {
  if (!ranges || ranges.length === 0) return true;
  return ranges.some((r) => r.side === side && line >= r.start && line <= r.end);
}
