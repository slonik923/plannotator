import React from 'react';
import type { GuideHeadChange } from '../../utils/guideHeadChange';

/** A quiet line at the top of a guide the PR has moved on from: what it was written for, where the PR is now. */
export const GuideHeadBanner: React.FC<{ change: GuideHeadChange }> = ({ change }) => {
  const { changedFiles } = change;
  return (
    <p data-guide-head-banner="" className="px-3 pt-3 font-mono text-[11px] text-muted-foreground/70 sm:px-6 lg:px-10">
      Written for {change.writtenSha.slice(0, 7)} · this PR is now at {change.currentSha.slice(0, 7)}
      {changedFiles !== null && (
        <>
          {' · '}
          {changedFiles === 0 ? 'no guide file changed since' : `${changedFiles} guide file${changedFiles === 1 ? '' : 's'} changed since`}
        </>
      )}
    </p>
  );
};
