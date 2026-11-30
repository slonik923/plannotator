import React from 'react';

/**
 * Shown over the guide while the whole stack is on screen. A guide is written for one PR compared against the PR
 * below it, so the whole-stack diff has no guide; one click goes back to this PR alone, where its guide opens.
 */
export const GuideStackScopeNotice: React.FC<{
  layerTarget: string;
  disabled?: boolean;
  onShowLayer: () => void;
}> = ({ layerTarget, disabled, onShowLayer }) => (
  <div
    role="status"
    data-guide-stack-scope=""
    className="mx-auto mt-6 flex max-w-[820px] flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-border bg-card px-4 py-3 text-[13px] text-foreground"
  >
    <span className="min-w-0 flex-1">
      Guides cover one PR at a time. You are comparing the whole stack, so there is no guide for this view.
    </span>
    <button
      type="button"
      disabled={disabled}
      onClick={onShowLayer}
      className="shrink-0 rounded-md bg-primary px-3 py-1.5 text-[12px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
    >
      Compare vs {layerTarget} and open the guide
    </button>
  </div>
);
