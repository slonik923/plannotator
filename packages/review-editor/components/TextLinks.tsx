import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { classifyCodeSpan, splitTextLinks } from '../utils/textLinks';

/** What a symbol lookup found: how many distinct definitions, and whether one is in this review's diff. */
export interface SymbolLookup {
  count: number;
  inDiff: boolean;
  /** Code navigation has no search backend (no `rg` on PATH): nothing could be looked up. */
  unavailable?: boolean;
  /** Not defined at this head, but a later PR of the stack adds it (there, at this file and line). */
  laterPR?: { number: number; url: string; filePath: string; line: number };
}

/** Where a lookup starts from: the file (and line) the words are about. */
export interface TextLinkOrigin {
  filePath: string;
  line?: number;
}

/**
 * The file the surrounding text is about (a chapter's first file, a note's
 * file and line), so a symbol lookup starts there: its language and ranking.
 */
const TextLinkOriginContext = createContext<TextLinkOrigin | null>(null);
export const TextLinkOriginProvider = TextLinkOriginContext.Provider;

/** Shown on plain code when the code navigation backend is missing. */
export const NO_RG_HINT = 'Code links need ripgrep (rg) on PATH';

/**
 * What links in review text can do (guide prose, note text, the PR
 * description). App provides it from the review's own code navigation; absent
 * (another host, a test), text stays as it was.
 */
export interface TextLinksValue {
  /** The review's file paths: what a file ref may name. */
  files: readonly string[];
  /** Code navigation can run (a local checkout). False: symbols stay plain code. */
  codeNav: boolean;
  /** One lookup per symbol (the host caches it): `/api/code-nav/resolve`. */
  lookupSymbol: (symbol: string, origin?: TextLinkOrigin) => Promise<SymbolLookup>;
  /** F12's step: one definition jumps there, several open the references panel; recorded in Back / Forward. */
  openSymbol: (symbol: string, origin?: TextLinkOrigin) => void;
  /** Opens a review file at a line (Go to File's jump). */
  openFile: (path: string, line?: number) => void;
  /** "added in #N": switch to that PR of the stack (then its file at the line), else open its page. */
  openLaterPR?: (pr: { number: number; url: string; filePath: string; line: number }) => void;
  /** A PR ref's link: its page on the platform, and a switch in place when it is in the current stack. Null: plain text. */
  prLink: (number: number) => { href?: string; switchTo?: () => void } | null;
}

const TextLinksContext = createContext<TextLinksValue | null>(null);
export const TextLinksProvider = TextLinksContext.Provider;

export function useTextLinks(): TextLinksValue | null {
  return useContext(TextLinksContext);
}

const LINK_RESET = 'cursor-pointer';

/**
 * Spans that came on screen wait here a moment; then, if fewer than `limit`
 * are waiting (a few names in a paragraph), each is looked up. More than that
 * (a page full of code) and none are: each waits for its hover or focus.
 */
export function createVisibleLookupGate(limit = 10, delayMs = 60) {
  const waiting = new Map<Element, () => void>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    timer = null;
    if (waiting.size >= limit) return;
    const asks = [...waiting.values()];
    waiting.clear();
    for (const ask of asks) ask();
  };
  return {
    seen(el: Element, ask: () => void) {
      waiting.set(el, ask);
      if (timer === null) timer = setTimeout(flush, delayMs);
    },
    gone(el: Element) {
      waiting.delete(el);
    },
    /** How many wait (tests). */
    get size() {
      return waiting.size;
    },
  };
}

const visibleLookups = createVisibleLookupGate();

/**
 * A link that is a span, not a button: its words stay selectable, so the PR
 * description's comment highlighter (and copying) works across it.
 */
const TextLink: React.FC<{ kind: string; className: string; title: string; onOpen: () => void; inDiff?: boolean; children: React.ReactNode }> = ({ kind, className, title, onOpen, inDiff, children }) => (
  <span
    role="link"
    tabIndex={0}
    data-text-link={kind}
    data-text-link-in-diff={inDiff ? '' : undefined}
    className={className}
    title={title}
    onClick={(e) => { e.stopPropagation(); onOpen(); }}
    onKeyDown={(e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      e.stopPropagation();
      onOpen();
    }}
  >
    {children}
  </span>
);
/** In the diff: a dotted underline in the accent colour. */
export const IN_DIFF_LINK =
  'underline decoration-dotted decoration-primary decoration-1 underline-offset-[3px] hover:decoration-solid';
/** Elsewhere in the repository: dashed and muted. */
export const ELSEWHERE_LINK =
  'underline decoration-dashed decoration-muted-foreground/60 decoration-1 underline-offset-[3px] hover:decoration-muted-foreground';

/**
 * An inline code span as a link when it names a review file (opens it at its
 * line) or a symbol code navigation finds (F12's jump). The symbol is looked
 * up lazily: once the span is on screen or hovered, never on load. Until then,
 * or when nothing is found or code navigation cannot run, it stays plain code.
 */
export const LinkedCodeSpan: React.FC<{ text: string; origin?: TextLinkOrigin | null; children: React.ReactNode }> = ({
  text,
  origin: originProp,
  children,
}) => {
  const links = useTextLinks();
  const contextOrigin = useContext(TextLinkOriginContext);
  const origin = originProp ?? contextOrigin ?? undefined;
  const link = links ? classifyCodeSpan(text, links.files) : null;
  const symbol = link?.kind === 'symbol' && links?.codeNav ? link.symbol : null;
  const [found, setFound] = useState<SymbolLookup | null>(null);
  const asked = useRef<string | null>(null);
  const ref = useRef<HTMLSpanElement>(null);

  const ask = () => {
    if (!symbol || !links || asked.current === symbol) return;
    asked.current = symbol;
    void links.lookupSymbol(symbol, origin).then((result) => {
      if (asked.current !== symbol) return;
      setFound(result);
      // No backend yet: a later hover asks again (the server looks for `rg` again too).
      if (result.unavailable) asked.current = null;
    });
  };
  const askRef = useRef(ask);
  askRef.current = ask;

  // On screen, a span is looked up only while few are (`visibleLookups`): a page of them waits for a hover.
  useEffect(() => {
    setFound(null);
    asked.current = null;
    const el = ref.current;
    if (!symbol || !el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) visibleLookups.seen(el, () => askRef.current());
        else visibleLookups.gone(el);
      }
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      visibleLookups.gone(el);
    };
  }, [symbol]);

  if (!links || !link) return <>{children}</>;
  if (link.kind === 'file') {
    const where = link.line ? `${link.path}:${link.line}` : link.path;
    return (
      <TextLink kind="file" className={`${LINK_RESET} ${IN_DIFF_LINK}`} title={`Open ${where}`} onOpen={() => links.openFile(link.path, link.line)}>
        {children}
      </TextLink>
    );
  }
  if (!symbol) return <>{children}</>;
  if (found && found.count === 0 && found.laterPR && links.openLaterPR) {
    const later = found.laterPR;
    const openLater = links.openLaterPR;
    return (
      <span data-text-link-later-pr={later.number}>
        {children}
        <TextLink
          kind="later-pr"
          className="ml-1 inline-flex items-center rounded-full border border-border px-1.5 text-[10px] font-medium leading-tight text-muted-foreground no-underline hover:bg-muted hover:text-foreground"
          title={`${symbol} is added in #${later.number} (${later.filePath}:${later.line}): switch to it`}
          onOpen={() => openLater(later)}
        >
          added in #{later.number}
        </TextLink>
      </span>
    );
  }
  if (!found || found.count === 0) {
    return (
      <span
        ref={ref}
        data-text-link-pending={symbol}
        data-text-link-unavailable={found?.unavailable ? '' : undefined}
        title={found?.unavailable ? NO_RG_HINT : undefined}
        onMouseEnter={ask}
        onFocus={ask}
      >
        {children}
      </span>
    );
  }
  return (
    <TextLink
      kind="symbol"
      inDiff={found.inDiff}
      className={`${LINK_RESET} ${found.inDiff ? IN_DIFF_LINK : ELSEWHERE_LINK}`}
      title={found.count > 1 ? `Find ${symbol}: ${found.count} definitions` : `Go to ${symbol}${found.inDiff ? ' (in this review)' : ''}`}
      onOpen={() => links.openSymbol(symbol, origin)}
    >
      {children}
    </TextLink>
  );
};

/**
 * Plain words with `#1234` PR refs and refs to review files as links. A PR in
 * the current stack switches in place (Cmd/Ctrl-click opens its page); any
 * other PR opens its page. Without a provider, the words as they are.
 */
export const LinkedText: React.FC<{ text: string }> = ({ text }) => {
  const links = useTextLinks();
  if (!links) return <>{text}</>;
  const parts = splitTextLinks(text, links.files);
  if (parts.length === 1 && parts[0]!.kind === 'text') return <>{text}</>;
  return (
    <>
      {parts.map((part, i) => {
        if (part.kind === 'text') return <React.Fragment key={i}>{part.text}</React.Fragment>;
        if (part.kind === 'file') {
          return (
            <TextLink key={i} kind="file" className={`${LINK_RESET} ${IN_DIFF_LINK}`} title={`Open ${part.text}`} onOpen={() => links.openFile(part.path, part.line)}>
              {part.text}
            </TextLink>
          );
        }
        const pr = links.prLink(part.number);
        if (!pr || (!pr.href && !pr.switchTo))
          return <React.Fragment key={i}>{part.text}</React.Fragment>;
        const switchTo = pr.switchTo;
        return (
          <a
            key={i}
            data-text-link="pr"
            data-text-link-in-stack={switchTo ? '' : undefined}
            href={pr.href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary font-medium hover:underline"
            title={
              switchTo
                ? `Switch to ${part.text} in this stack${pr.href ? ` (⌘/Ctrl-click: ${pr.href})` : ''}`
                : pr.href
            }
            onClick={(e) => {
              e.stopPropagation();
              if (!switchTo || e.metaKey || e.ctrlKey || e.shiftKey) return;
              e.preventDefault();
              switchTo();
            }}
          >
            {part.text}
          </a>
        );
      })}
    </>
  );
};
