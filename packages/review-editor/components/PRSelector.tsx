import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { SearchableSelect } from '@plannotator/ui/components/SearchableSelect';
import { PullRequestIcon } from '@plannotator/ui/components/PullRequestIcon';
import { getItem, setItem } from '@plannotator/ui/utils/storage';
import type { PRListItem } from '@plannotator/shared/pr-types';

type PRItem = PRListItem;

const stateColors: Record<PRItem['state'], string> = {
  open: 'text-success',
  merged: 'text-annotation-comment',
  closed: 'text-muted-foreground/60',
};

const stateLabels: Record<PRItem['state'], string> = {
  open: 'Open',
  merged: 'Merged',
  closed: 'Closed',
};

interface PRSelectorProps {
  mrNumberLabel: string;
  numberPrefix: string;
  prTitle: string;
  currentNumber: number;
  onSelect: (url: string) => void;
  disabled?: boolean;
}

const HIDE_MERGED_PR_KEY = 'plannotator-pr-list-hide-merged';
/** How long typing pauses before the switcher asks the platform's search. */
const PR_SEARCH_DELAY_MS = 350;

const reasonLabels: Record<NonNullable<PRItem['reason']>, string> = {
  'review-requested': 'Review requested',
  authored: 'Yours',
};

function matchesText(item: PRItem, query: string): boolean {
  const lower = query.trim().toLowerCase().replace(/^#(?=\d)/, '');
  return (
    item.title.toLowerCase().includes(lower) ||
    String(item.number).includes(lower) ||
    item.author.toLowerCase().includes(lower)
  );
}

export function PRSelector({ mrNumberLabel, numberPrefix, prTitle, currentNumber, onSelect, disabled }: PRSelectorProps) {
  const [prs, setPrs] = useState<PRItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [fetched, setFetched] = useState(false);
  const [hideMerged, setHideMerged] = useState(() => getItem(HIDE_MERGED_PR_KEY) === 'true');

  // The platform's answer to the typed text: the loaded list only holds the PRs that concern the person and the
  // newest ones, so anything older is found by searching. Local matches show at once; these join them.
  const [searched, setSearched] = useState<{ query: string; prs: PRItem[] } | null>(null);
  const [searching, setSearching] = useState(false);
  const latestQueryRef = useRef('');
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (searchTimerRef.current) clearTimeout(searchTimerRef.current); }, []);

  const handleSearchChange = useCallback((text: string) => {
    const query = text.trim();
    latestQueryRef.current = query;
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    if (!query) {
      setSearched(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    searchTimerRef.current = setTimeout(() => {
      fetch(`/api/pr-list?q=${encodeURIComponent(query)}`)
        .then(res => (res.ok ? res.json() : { prs: [] }))
        .then((data: { prs?: PRItem[] }) => {
          if (latestQueryRef.current === query) setSearched({ query, prs: data.prs ?? [] });
        })
        .catch(() => {
          if (latestQueryRef.current === query) setSearched({ query, prs: [] });
        })
        .finally(() => {
          if (latestQueryRef.current === query) setSearching(false);
        });
    }, PR_SEARCH_DELAY_MS);
  }, []);

  const selectedId = String(currentNumber);

  const searchedIds = useMemo(() => new Set(searched?.prs.map(pr => pr.id) ?? []), [searched]);
  const listed = useMemo(() => {
    if (!searched) return prs;
    const local = prs.filter(pr => matchesText(pr, searched.query));
    const localIds = new Set(local.map(pr => pr.id));
    return [...local, ...searched.prs.filter(pr => !localIds.has(pr.id))];
  }, [prs, searched]);

  const visiblePrs = useMemo(
    () => hideMerged ? listed.filter(pr => pr.state === 'open') : listed,
    [listed, hideMerged],
  );

  const openCount = useMemo(() => prs.filter(pr => pr.state === 'open').length, [prs]);
  const mergedCount = useMemo(() => prs.filter(pr => pr.state !== 'open').length, [prs]);

  function toggleHideMerged() {
    const next = !hideMerged;
    setHideMerged(next);
    setItem(HIDE_MERGED_PR_KEY, String(next));
  }

  useEffect(() => { setPrs([]); setFetched(false); setSearched(null); }, [currentNumber]);

  const handleOpen = useCallback((open: boolean) => {
    if (open && !fetched) {
      setLoading(true);
      fetch('/api/pr-list')
        .then(res => {
          if (!res.ok) throw new Error('Failed to fetch');
          return res.json();
        })
        .then((data: { prs?: PRItem[] }) => {
          setPrs(data.prs ?? []);
          setFetched(true);
        })
        .catch(() => setPrs([]))
        .finally(() => setLoading(false));
    }
  }, [fetched]);

  return (
    <SearchableSelect
      items={visiblePrs}
      selectedId={selectedId}
      onSelect={(item) => {
        if (item.number !== currentNumber) {
          onSelect(item.url);
        }
      }}
      filterFn={(item, q) => searchedIds.has(item.id) || matchesText(item, q)}
      onSearchChange={handleSearchChange}
      placeholder="Search pull requests, or #number"
      emptyMessage={loading ? 'Loading...' : searching ? 'Searching…' : 'No pull requests found'}
      align="start"
      width="w-[min(20rem,calc(100vw-1rem))]"
      onOpenChange={handleOpen}
      headerContent={mergedCount > 0 ? (
        <div className="flex items-center justify-between px-3 py-1.5 border-b border-border/50">
          <span className="text-xs text-muted-foreground/60">
            {hideMerged ? `${openCount} open · ${mergedCount} hidden` : `${openCount} open, ${prs.length} total`}
          </span>
          <button
            data-pn-touch-target
            type="button"
            onClick={toggleHideMerged}
            title={hideMerged ? 'Show merged PRs' : 'Hide merged PRs'}
            className={`cc-blocking-toggle ${hideMerged ? 'is-on' : ''}`}
            style={{ borderLeft: 'none', marginLeft: 0 }}
          >
            <span className="cc-toggle-track"><span className="cc-toggle-thumb" /></span>
            <span>Hide merged</span>
          </button>
        </div>
      ) : undefined}
      renderTrigger={({ open }) => (
        <button
          data-pn-touch-target
          type="button"
          disabled={disabled}
          className="h-7 text-xs text-annotation-comment/80 hover:text-annotation-comment inline-flex items-center gap-1 truncate max-w-[340px] rounded px-1 -mx-1 transition-colors hover:bg-muted/20 disabled:opacity-60 disabled:cursor-wait"
          title={prTitle}
        >
          <PullRequestIcon className="w-3 h-3 flex-shrink-0" />
          <span className="font-mono whitespace-nowrap">{mrNumberLabel}</span>
          <span className="truncate hidden lg:inline">{prTitle}</span>
          <svg
            className={`w-2.5 h-2.5 flex-shrink-0 text-muted-foreground/30 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2.5}
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </button>
      )}
      renderItem={(item, { isSelected }) => (
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className={`font-mono ${isSelected ? 'text-foreground font-medium' : 'text-foreground/80'}`}>
              {numberPrefix}{item.number}
            </span>
            <span className="flex items-center gap-1.5">
              {item.reason && (
                <span className="text-xs text-primary" data-pr-reason={item.reason}>{reasonLabels[item.reason]}</span>
              )}
              <span className={`text-xs ${stateColors[item.state]}`}>
                {stateLabels[item.state]}
              </span>
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-muted-foreground/60">
            <span className="truncate">{item.title}</span>
            <span className="flex-shrink-0">@{item.author}</span>
          </div>
        </div>
      )}
    />
  );
}
