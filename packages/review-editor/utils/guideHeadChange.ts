import { hashPatchHunks } from '@plannotator/core/diff-files';
import type { GuideWrittenFor } from '@plannotator/core/guide';
import { samePR } from './guideForPR';

export interface GuideHeadChange {
  /** The commit the guide was written for, and the PR's head now. */
  currentSha: string;
  writtenSha: string;
  /** Guide files whose patch is not what the guide was written against (changed, or gone). Null: the old patch was not kept. */
  changedFiles: number | null;
}

/** One sha is a prefix of the other (a guide imported with a short `--head`): the same commit. */
function sameCommit(a: string, b: string): boolean {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  return x.startsWith(y) || y.startsWith(x);
}

/**
 * What to tell the reader when the PR has moved on since the guide was written: both commits, and how many of the
 * guide's files differ now (their stored fingerprint against the current patch's). Null when the guide names no
 * commit, the review is not of a PR, or the head is the one the guide was written for.
 */
export function guideHeadChange(
  writtenFor: GuideWrittenFor | undefined,
  currentHeadSha: string | undefined,
  files: readonly { path: string; patch: string }[],
): GuideHeadChange | null {
  if (!writtenFor?.headSha || !currentHeadSha || sameCommit(writtenFor.headSha, currentHeadSha)) return null;
  const stored = Object.entries(writtenFor.patchHashes);
  const current = new Map(files.map((file) => [file.path, file.patch]));
  const changedFiles = stored.length === 0
    ? null
    : stored.filter(([path, hash]) => {
        const patch = current.get(path);
        return patch === undefined || hashPatchHunks(patch) !== hash;
      }).length;
  return { currentSha: currentHeadSha, writtenSha: writtenFor.headSha, changedFiles };
}

/** Which version of which PR a guide was written for, against the review on screen (the guide's header line). */
export type GuideVersion =
  | { kind: 'current'; label?: string; writtenSha: string }
  | { kind: 'older'; label?: string; change: GuideHeadChange }
  | { kind: 'other-pr'; label?: string; writtenSha: string };

export function guideVersion(
  writtenFor: GuideWrittenFor | undefined,
  current: { prUrl?: string; headSha?: string; files: readonly { path: string; patch: string }[] },
): GuideVersion | null {
  if (!writtenFor?.headSha) return null;
  const label = writtenFor.label;
  if (writtenFor.prUrl && current.prUrl && !samePR(writtenFor.prUrl, current.prUrl)) {
    return { kind: 'other-pr', label, writtenSha: writtenFor.headSha };
  }
  const change = guideHeadChange(writtenFor, current.headSha, current.files);
  if (change) return { kind: 'older', label, change };
  return current.headSha ? { kind: 'current', label, writtenSha: writtenFor.headSha } : null;
}
