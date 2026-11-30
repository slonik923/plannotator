import React from 'react';
import type { GuideVersion } from '../../utils/guideHeadChange';

const short = (sha: string) => sha.slice(0, 7);

/**
 * The guide header's line about what the guide was written for: this PR's current version, an older version (both
 * commits and how many guide files changed since), or another PR. `onRegenerate` adds the link to write it again.
 */
export const GuideHeadBanner: React.FC<{ version: GuideVersion; onRegenerate?: () => void }> = ({ version, onRegenerate }) => {
  const what = version.label ? `${version.label} at ` : '';
  const tone =
    version.kind === 'current' ? 'bg-success' : version.kind === 'older' ? 'bg-warning' : 'bg-destructive';
  let text: React.ReactNode;
  if (version.kind === 'current') {
    text = <>Written for {what}{short(version.writtenSha)} · the PR&rsquo;s current version</>;
  } else if (version.kind === 'other-pr') {
    text = <>Written for {what}{short(version.writtenSha)} · not the PR on screen</>;
  } else {
    const { changedFiles, currentSha, writtenSha } = version.change;
    text = (
      <>
        Written for an older version: {what}{short(writtenSha)} · this PR is now at {short(currentSha)}
        {changedFiles !== null && (
          <>
            {' · '}
            {changedFiles === 0 ? 'no guide file changed since' : `${changedFiles} guide file${changedFiles === 1 ? '' : 's'} changed since`}
          </>
        )}
      </>
    );
  }
  return (
    <span data-guide-head-banner={version.kind} className="inline-flex flex-wrap items-center gap-x-1.5">
      <span aria-hidden className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${tone}`} />
      <span>{text}</span>
      {version.kind !== 'current' && onRegenerate && (
        <>
          <span aria-hidden>·</span>
          <button type="button" onClick={onRegenerate} className="underline-offset-2 hover:text-foreground hover:underline">
            Regenerate
          </button>
        </>
      )}
    </span>
  );
};
