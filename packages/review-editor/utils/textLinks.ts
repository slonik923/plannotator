/**
 * What in review text (guide prose, note text, the PR description) can be a
 * link: an inline code span that names a symbol or a file of the review, and
 * `#1234` PR refs and `path/file.ts:42` file refs in plain words. Pure: the
 * view decides what a link does (code-nav, a file jump, a PR switch).
 */

export type CodeSpanLink =
  | { kind: 'symbol'; symbol: string }
  | { kind: 'file'; path: string; line?: number };

/** An identifier or a member path (`foo`, `Foo.bar`, `foo()`); nothing with spaces or operators. */
const IDENTIFIER_PATH = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*(?:\(\))?$/;

/** Words that read as identifiers but name no definition worth looking up: literals and common English. */
const NOT_SYMBOLS = new Set([
  'True', 'False', 'None',
  ...'a an the and or not no yes in on at to of for by from with into onto out up down off over under then than this that these those it its is are was were be been being has have had do does did done can could will would should may might must shall all any each every some none more most less least much many few other another such same both either neither own only just also very too here there where when what which who whom whose why how new old get set put add use make take give go come run move copy keep send read write load save open close start stop show hide find look call pass return throw catch try wait value values item items list lists data info name names type types kind key keys id ids text string strings number numbers count total size length index field fields entry entries user users file files path paths line lines word words page pages time date day days year state status mode case cases part parts step steps rule rules note notes test tests result results error errors event events input output inputs outputs source target change changes update updates check checks order point points level levels first last next prev previous before after again once still even ever never always often maybe like unlike about above below between through during while until since convert parse format build create delete remove clear reset apply merge split join sort filter map reduce match replace fetch push pull view edit print true false null none undefined self nil this'.split(' '),
]);

/** Literals that are never a definition, even as a member (`x.null`). */
const LITERALS = new Set(['true', 'false', 'null', 'undefined', 'this', 'self', 'nil', 'None', 'True', 'False']);

/**
 * Whether a plain identifier is worth a lookup: it has a capital, an
 * underscore or a digit (`costBasis`, `TenantScope`, `MAX_RETRY`), or it is at
 * least four letters and not a common word. Plain words (`in`, `move`,
 * `value`) are not.
 */
function looksLikeSymbol(name: string): boolean {
  if (NOT_SYMBOLS.has(name)) return false;
  return /[A-Z_\d$]/.test(name) || name.length >= 4;
}

/** The symbol a code span names (a member path's last part, without `()`), or null. */
export function symbolOfCodeSpan(text: string): string | null {
  const trimmed = text.trim();
  if (trimmed !== text || !IDENTIFIER_PATH.test(trimmed)) return null;
  const call = trimmed.endsWith('()');
  const parts = trimmed.replace(/\(\)$/, '').split('.');
  const last = parts[parts.length - 1]!;
  if (last.length < 2 || LITERALS.has(last)) return null;
  // A member path (`origin.value`) or a call (`loadStandard()`) reads as code whatever its words are.
  if (parts.length > 1 || call) return last;
  return looksLikeSymbol(last) ? last : null;
}

/**
 * The review file a reference names (`path/to/file.ts`, `file.ts:42`,
 * `file.ts:42-50`, `file.ts#L42`): an exact path of the review, else the one
 * review file ending in `/<name>`. Null when none or several match.
 */
export function fileRefOf(
  text: string,
  files: readonly string[]
): { path: string; line?: number } | null {
  const m = /^\.?\/?([^\s:#]+?)(?::(\d+)(?:-\d+)?|#L(\d+)(?:-L?\d+)?)?$/.exec(text.trim());
  if (!m) return null;
  const candidate = m[1]!;
  if (!/\.[A-Za-z0-9]+$/.test(candidate) && !files.includes(candidate)) return null;
  const line = m[2] ?? m[3];
  const at = line ? { line: Number(line) } : {};
  if (files.includes(candidate)) return { path: candidate, ...at };
  const ends = files.filter((f) => f.endsWith(`/${candidate}`));
  return ends.length === 1 ? { path: ends[0]!, ...at } : null;
}

/** What a code span links to: a review file first, else a symbol; null leaves it plain code. */
export function classifyCodeSpan(text: string, files: readonly string[]): CodeSpanLink | null {
  const file = fileRefOf(text, files);
  if (file) return { kind: 'file', ...file };
  const symbol = symbolOfCodeSpan(text);
  return symbol ? { kind: 'symbol', symbol } : null;
}

export type TextLinkPart =
  | { kind: 'text'; text: string }
  | { kind: 'pr'; text: string; number: number }
  | { kind: 'file'; text: string; path: string; line?: number };

const PR_REF = String.raw`(?<![\w&#/])#(\d{1,7})(?![\w-])`;
const FILE_REF = String.raw`(?<![\w/.-])(?:\.\/)?[\w.-]*(?:\/[\w.-]+)*\.[A-Za-z0-9]{1,8}(?::\d+(?:-\d+)?)?(?![\w/])`;

/** Whether plain words may hold a ref at all (cheap; most prose has none). */
export function mayHoldTextLinks(text: string): boolean {
  return /#\d|\/[\w-]+\.|\.[A-Za-z0-9]{1,8}:\d/.test(text);
}

/**
 * Plain words split into text, `#1234` PR refs and refs to review files. A
 * file ref only counts when it names a review file (`fileRefOf`).
 */
export function splitTextLinks(text: string, files: readonly string[]): TextLinkPart[] {
  if (!mayHoldTextLinks(text)) return [{ kind: 'text', text }];
  const re = new RegExp(`${PR_REF}|${FILE_REF}`, 'g');
  const parts: TextLinkPart[] = [];
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const token = m[0];
    let part: TextLinkPart | null = null;
    if (m[1] !== undefined) part = { kind: 'pr', text: token, number: Number(m[1]) };
    else if (token.includes('/') || /:\d/.test(token)) {
      const file = fileRefOf(token, files);
      if (file) part = { kind: 'file', text: token, ...file };
    }
    if (!part) continue;
    if (m.index > last) parts.push({ kind: 'text', text: text.slice(last, m.index) });
    parts.push(part);
    last = m.index + token.length;
  }
  if (last < text.length) parts.push({ kind: 'text', text: text.slice(last) });
  return parts.length > 0 ? parts : [{ kind: 'text', text }];
}

/** A PR's page on its platform, from the current PR's URL (`…/pull/12`, `…/-/merge_requests/12`, `…/pull-requests/12`). */
export function prUrlFor(currentPrUrl: string | undefined, number: number): string | undefined {
  if (!currentPrUrl) return undefined;
  const m = /^(.*\/(?:pull|pulls|merge_requests|pull-requests))\/\d+(?:[/?#].*)?$/.exec(
    currentPrUrl
  );
  return m ? `${m[1]}/${number}` : undefined;
}

/**
 * What a text link does with a symbol's definitions: one distinct definition
 * jumps there (`only`), several open the references panel; `inDiff` when a
 * definition sits on a line this review's diff shows (`lineInDiff`).
 */
export function summarizeDefinitions(
  definitions: readonly { filePath: string; line: number; primary?: true }[],
  lineInDiff: (path: string, line: number) => boolean,
): { count: number; inDiff: boolean } {
  const distinct = [...new Map(definitions.map((d) => [`${d.filePath}:${d.line}`, d])).values()];
  // A ranked-first definition makes the link a jump: it counts as one, styled by where it is.
  const primary = distinct.find((d) => d.primary);
  if (primary) return { count: 1, inDiff: lineInDiff(primary.filePath, primary.line) };
  return { count: distinct.length, inDiff: distinct.some((d) => lineInDiff(d.filePath, d.line)) };
}

/**
 * A symbol link's click: exactly one distinct definition jumps there (shown
 * in the diff when its line is in it, else in its file, as F12 does); none or
 * several open the references panel.
 */
export function symbolLinkStep<T extends { filePath: string; line: number; primary?: true }>(
  definitions: readonly T[],
  lineInDiff: (path: string, line: number) => boolean,
): { kind: 'jump'; to: T; inDiff: boolean } | { kind: 'references' } {
  const distinct = [...new Map(definitions.map((d) => [`${d.filePath}:${d.line}`, d])).values()];
  // One, or the one the server ranked first (`primary`: the only one in a changed file, or the only non-test one).
  const to = distinct.length === 1 ? distinct[0]! : distinct.find((d) => d.primary);
  if (!to) return { kind: 'references' };
  return { kind: 'jump', to, inDiff: lineInDiff(to.filePath, to.line) };
}

/**
 * Where a text link's lookup starts: the file the words are about (a
 * chapter's first file, a note's file and line), else the review's first
 * file (the PR description). Its language steers the search.
 */
export function textLinkRequestOrigin(
  origin: { filePath: string; line?: number } | null | undefined,
  files: readonly string[],
): { filePath: string; line: number } | null {
  if (origin?.filePath) return { filePath: origin.filePath, line: origin.line && origin.line > 0 ? origin.line : 1 };
  return files[0] ? { filePath: files[0], line: 1 } : null;
}
