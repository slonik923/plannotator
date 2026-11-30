import type { SavedGuideListEntry, SavedGuideWhere } from '@plannotator/shared/guide';
import { samePR } from './guideForPR';

export const GUIDE_SEARCH_THRESHOLD = 8;

/** `stack`: a guide of another PR in this stack, opened by loading that PR. */
export type GuideGroupKey = SavedGuideWhere | 'stack';

export interface GuideGroup {
  key: GuideGroupKey;
  label: string;
  entries: SavedGuideListEntry[];
}

export function guideGroupLabel(key: GuideGroupKey, prMode: boolean): string {
  if (key === 'diff') return 'This diff';
  if (key === 'target') return prMode ? 'This PR' : 'This branch';
  if (key === 'stack') return 'Other PRs in this stack';
  return 'Earlier';
}

export function groupSavedGuides(
  entries: readonly SavedGuideListEntry[],
  { prMode, query = '', stackPrUrls = [] }: { prMode: boolean; query?: string; stackPrUrls?: readonly string[] },
): GuideGroup[] {
  const q = query.trim().toLowerCase();
  const matching = q
    ? entries.filter((e) => e.title.toLowerCase().includes(q) || e.label.toLowerCase().includes(q))
    : entries;
  // Stack guides follow the stack's order (base first), each PR's newest guide first.
  const stackIndex = (e: SavedGuideListEntry) => (e.prUrl ? stackPrUrls.findIndex((url) => samePR(url, e.prUrl)) : -1);
  const groupOf = (e: SavedGuideListEntry): GuideGroupKey => {
    const where = e.where ?? 'other';
    return where === 'other' && stackIndex(e) >= 0 ? 'stack' : where;
  };
  const order: GuideGroupKey[] = ['diff', 'target', 'stack', 'other'];
  return order
    .map((key) => ({
      key,
      label: guideGroupLabel(key, prMode),
      entries: matching
        .filter((e) => groupOf(e) === key)
        .sort((a, b) => (key === 'stack' ? stackIndex(a) - stackIndex(b) : 0) || b.savedAt - a.savedAt),
    }))
    .filter((group) => group.entries.length > 0);
}

export function guideProgressText(progress: SavedGuideListEntry['progress']): string {
  if (progress.total === 0) return '';
  if (progress.reviewed === 0) return `${progress.total} chapters, not started`;
  if (progress.reviewed >= progress.total) return `All ${progress.total} chapters read`;
  return `${progress.reviewed} of ${progress.total} read`;
}

export function guideMismatchText(entry: Pick<SavedGuideListEntry, 'moved' | 'where'>): string | null {
  if (entry.where === 'target' || (entry.where === undefined && entry.moved)) return 'Written for an earlier version of this diff';
  return null;
}

export function savedAgo(savedAt: number, now = Date.now()): string {
  if (!savedAt) return '';
  const minutes = Math.floor((now - savedAt) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(savedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function resumeFile(
  sections: ReadonlyArray<{ diffs: ReadonlyArray<{ file: string }> }>,
  reviewed: readonly boolean[],
  filesInDiff: ReadonlySet<string>,
): string | null {
  if (!reviewed.some(Boolean)) return null;
  for (let i = 0; i < sections.length; i++) {
    if (reviewed[i]) continue;
    const file = sections[i].diffs.find((d) => filesInDiff.has(d.file))?.file;
    if (file) return file;
  }
  return null;
}
