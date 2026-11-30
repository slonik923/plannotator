import type { SavedGuideListEntry } from '@plannotator/shared/guide';
import type { PRDiffScope } from '@plannotator/shared/pr-stack';

/** One PR's url in one spelling (case, trailing slash), to compare and to key by. */
export function prKey(url: string): string {
  return url.trim().replace(/\/+$/, '').toLowerCase();
}

/** A guide is written for one PR's diff: is it this PR? */
export function samePR(a: string | undefined, b: string | undefined): boolean {
  return !!a && !!b && prKey(a) === prKey(b);
}

export type GuideOpenPlan =
  | { kind: 'open' }
  | { kind: 'switch-pr'; prUrl: string }
  | { kind: 'switch-scope'; prUrl: string };

/**
 * What opening a saved guide takes. A guide draws its code from the diff on screen, so it opens only over the
 * PR it was written for, compared against the PR below it (the layer): another PR's guide first loads that PR,
 * and the whole-stack view first goes back to this PR alone.
 */
export function planGuideOpen({
  guidePrUrl,
  currentPrUrl,
  scope,
}: {
  guidePrUrl: string | undefined;
  currentPrUrl: string | undefined;
  scope: PRDiffScope | undefined;
}): GuideOpenPlan {
  if (!guidePrUrl || !currentPrUrl) return { kind: 'open' };
  if (!samePR(guidePrUrl, currentPrUrl)) return { kind: 'switch-pr', prUrl: guidePrUrl };
  if (scope === 'full-stack') return { kind: 'switch-scope', prUrl: currentPrUrl };
  return { kind: 'open' };
}

/** The guide to open for a PR: the newest one written for its current head, else the newest one written for it. */
export function pickGuideForPR(
  entries: readonly SavedGuideListEntry[],
  prUrl: string
): SavedGuideListEntry | null {
  const forPR = entries.filter((entry) => samePR(entry.prUrl, prUrl));
  const newest = (list: SavedGuideListEntry[]) =>
    list.reduce<SavedGuideListEntry | null>(
      (best, entry) => (!best || entry.savedAt > best.savedAt ? entry : best),
      null
    );
  return newest(forPR.filter((entry) => entry.where === 'diff')) ?? newest(forPR);
}
