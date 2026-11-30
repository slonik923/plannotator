import type { GuideDiffRef } from '@plannotator/core/guide';
import type { GuideDiffRange } from '@plannotator/core/guide-notes';

/**
 * The files a chapter holds only in parts, with every range it holds of each. A file it also holds whole is left
 * out: all of it is the chapter's.
 */
export function chapterRangesOf(diffs: readonly Pick<GuideDiffRef, 'file' | 'ranges'>[]): Map<string, GuideDiffRange[]> {
  const whole = new Set(diffs.filter((ref) => !ref.ranges || ref.ranges.length === 0).map((ref) => ref.file));
  const parts = new Map<string, GuideDiffRange[]>();
  for (const ref of diffs) {
    if (whole.has(ref.file) || !ref.ranges || ref.ranges.length === 0) continue;
    parts.set(ref.file, [...(parts.get(ref.file) ?? []), ...ref.ranges]);
  }
  return parts;
}
