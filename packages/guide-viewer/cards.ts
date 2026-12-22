import { isLineRangeInPatch, sliceDiffFileToRanges } from '@plannotator/core/diff-files';
import { guideFileKey, guideRangesContain, type GuideDiffRange } from '@plannotator/core/guide-notes';
import type { GuideDiffRef } from '@plannotator/core/guide';
import type { DiffFile } from './types';

/**
 * A chapter's card of a file. A whole-file placement is the review's own `DiffFile`, untouched. A ranged placement is a
 * copy cut down to its ranges (`sliceDiffFileToRanges`: same path, line numbers kept so annotations still line up),
 * with the key that tells it from the file's other cards.
 */
export type GuideCardFile = DiffFile & { cardKey?: string; ranges?: GuideDiffRange[] };

/** What the viewport window, the file shell and a reveal call a card: the path, or path plus ranges for a ranged one. */
export function cardKeyOf(file: GuideCardFile): string {
  return file.cardKey ?? file.path;
}

/** The card a ref places: the review's file, or a ranged cut of it. `others`: the ranges of the file's other cards. */
export function cardForRef(file: DiffFile, ref: Pick<GuideDiffRef, 'file' | 'ranges'>, others?: readonly GuideDiffRange[]): GuideCardFile {
  if (!ref.ranges || ref.ranges.length === 0) return file;
  return { ...sliceDiffFileToRanges(file, ref.ranges, others), cardKey: guideFileKey(ref.file, ref.ranges), ranges: ref.ranges };
}

/** A line to take the reader to: the card whose ranges hold it wins. */
export type GuideRevealLine = { side: 'old' | 'new'; line: number };

/** Which of a file's cards a reveal goes to: the one whose ranges hold the line, else a whole-file card, else the one
 *  that shows the line, else the first. */
export function pickCardKey(cards: readonly GuideCardFile[], line?: GuideRevealLine): string | undefined {
  if (cards.length === 0) return undefined;
  if (cards.length === 1) return cardKeyOf(cards[0]!);
  if (line) {
    const ranged = cards.find((card) => card.ranges && guideRangesContain(card.ranges, line.side, line.line));
    if (ranged) return cardKeyOf(ranged);
    const whole = cards.find((card) => !card.ranges);
    if (whole) return cardKeyOf(whole);
    const shown = cards.find((card) => isLineRangeInPatch(card.patch, line.line, line.line, line.side));
    if (shown) return cardKeyOf(shown);
  }
  return cardKeyOf(cards[0]!);
}
