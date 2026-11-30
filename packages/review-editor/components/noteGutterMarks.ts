/**
 * Notes the reviewer hid one by one, drawn as dots in the line-number column
 * (the gutter) of the line they were on: a 16px round dot per note in the
 * kind's colour with the kind's first letter, several side by side on a line
 * with several hidden notes; a click shows the note again.
 *
 * Pierre has no per-line gutter slot: line decorations and injected rows live
 * on its internal hunks renderer (not the React `CodeView`/`FileDiff` props),
 * `renderGutterUtility` is one element that follows the hovered line, and a
 * line annotation is a row under the line, not in the gutter. So, like
 * `hostLineMarks.ts` (the Inbox's risk bars at a line's end), the view keeps
 * real buttons in the file's shadow root itself and puts them back each time
 * Pierre draws the line again (a MutationObserver per file root): it survives
 * virtualisation (a recycled file root is re-kept on post-render) and works in
 * split and unified views, old and new sides. The gutter cell is found through
 * the line's content cell (`hostLineSelectors`) and the `data-line-index` the
 * two cells share, so an old-side context line in the unified view (whose
 * gutter shows only the new number) still gets its dot.
 */
import type { CodeAnnotation } from '@plannotator/ui/types';
import {
  isNoteAnnotation,
  isKnownNoteKind,
  noteKindLabel,
} from '@plannotator/ui/utils/noteAnnotations';
import { hostLineSelectors } from './hostLineMarks';

export interface NoteGutterDot {
  id: string;
  kind?: string;
}

/** The hidden notes on one line of one side of one file. */
export interface NoteGutterMark {
  filePath: string;
  side: 'old' | 'new';
  line: number;
  notes: NoteGutterDot[];
}

export const NO_NOTE_GUTTER_MARKS: readonly NoteGutterMark[] = [];

/**
 * The gutter marks for a diff's annotations: every hidden line note
 * (`noteCollapsed`, set by the host on a note hidden one by one), grouped by
 * file, side and line (the note's last line, where its card was), in order.
 */
export function hiddenNoteGutterMarks(annotations: readonly CodeAnnotation[]): NoteGutterMark[] {
  const marks = new Map<string, NoteGutterMark>();
  for (const a of annotations) {
    if (
      !isNoteAnnotation(a) ||
      !a.noteCollapsed ||
      (a.scope ?? 'line') !== 'line' ||
      !(a.lineEnd > 0)
    )
      continue;
    const side = a.side === 'old' ? 'old' : 'new';
    const key = `${a.filePath}\u0000${side}\u0000${a.lineEnd}`;
    const mark = marks.get(key) ?? { filePath: a.filePath, side, line: a.lineEnd, notes: [] };
    mark.notes.push({ id: a.id, ...(a.kind ? { kind: a.kind } : {}) });
    marks.set(key, mark);
  }
  return [...marks.values()];
}

/** Whether a line note is drawn as a gutter dot instead of a card. */
export function drawnInGutter(
  annotation: Pick<CodeAnnotation, 'type' | 'noteCollapsed' | 'scope' | 'lineEnd'>
): boolean {
  return (
    isNoteAnnotation(annotation) &&
    !!annotation.noteCollapsed &&
    (annotation.scope ?? 'line') === 'line' &&
    annotation.lineEnd > 0
  );
}

/** The letter on a kind's dot: its label's first letter ("Used by" → U). */
export function noteDotLetter(kind: string | undefined): string {
  return noteKindLabel(kind).charAt(0).toUpperCase();
}

export const NOTE_GUTTER_ATTR = 'data-note-gutter-marks';
export const NOTE_GUTTER_DOT_ATTR = 'data-note-gutter-dot';

/** The dots' CSS, in the file's shadow root through Pierre's `unsafeCSS`. */
export const NOTE_GUTTER_MARKS_CSS = `
[data-column-number]:has(> [${NOTE_GUTTER_ATTR}]) { position: relative; }
[${NOTE_GUTTER_ATTR}] { position: absolute; left: 2px; top: calc((1lh - 16px) / 2); display: flex; gap: 2px; z-index: 2; pointer-events: auto; }
[${NOTE_GUTTER_DOT_ATTR}] { width: 16px; height: 16px; margin: 0; padding: 0; border: 0; border-radius: 9999px; display: inline-flex; align-items: center; justify-content: center; font: 700 9px/1 var(--font-sans, system-ui, sans-serif); color: #fff; cursor: pointer; box-shadow: 0 0 0 1.5px var(--diffs-bg, var(--background, #fff)); appearance: none; user-select: none; -webkit-user-select: none; }
[${NOTE_GUTTER_DOT_ATTR}]:hover { filter: brightness(1.12); }
[${NOTE_GUTTER_DOT_ATTR}]:focus { outline: none; }
[${NOTE_GUTTER_DOT_ATTR}]:focus-visible { outline: 2px solid var(--primary, #3b82f6); outline-offset: 1px; }
`;

function colorOf(kind: string | undefined): string {
  const trimmed = kind?.trim();
  return `var(--note-${isKnownNoteKind(trimmed) ? trimmed : 'other'})`;
}

/** The gutter cell of a line on its side, found through its content cell's `data-line-index`. */
export function gutterCellFor(
  root: ParentNode,
  side: 'old' | 'new',
  line: number
): HTMLElement | null {
  for (const selector of hostLineSelectors(side, line)) {
    const content = root.querySelector<HTMLElement>(selector);
    if (!content) continue;
    const index = content.getAttribute('data-line-index');
    if (index == null) continue;
    const column = content.closest('[data-code]') ?? root;
    const cell = column.querySelector<HTMLElement>(
      `[data-column-number][data-line-index="${CSS.escape(index)}"]`
    );
    if (cell) return cell;
  }
  return null;
}

interface Keeper {
  marks: readonly NoteGutterMark[];
  onShow: { current: ((id: string) => void) | undefined };
  observer: MutationObserver;
  applying: boolean;
}

const keepers = new WeakMap<ShadowRoot | HTMLElement, Keeper>();

function signature(mark: NoteGutterMark): string {
  return mark.notes.map((n) => `${n.id}:${n.kind ?? ''}`).join('|');
}

function makeGroup(mark: NoteGutterMark, keeper: Keeper): HTMLElement {
  const group = document.createElement('span');
  group.setAttribute(NOTE_GUTTER_ATTR, signature(mark));
  for (const note of mark.notes) {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.setAttribute(NOTE_GUTTER_DOT_ATTR, note.id);
    const label = `Show note: ${noteKindLabel(note.kind)}`;
    dot.setAttribute('aria-label', label);
    dot.title = label;
    dot.textContent = noteDotLetter(note.kind);
    dot.style.background = colorOf(note.kind);
    dot.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      keeper.onShow.current?.(note.id);
    });
    // A press on a dot is the dot's: never the gutter's line selection under it.
    for (const type of [
      'pointerdown',
      'mousedown',
      'mouseup',
      'pointerup',
      'touchstart',
    ] as const) {
      dot.addEventListener(type, (e) => e.stopPropagation());
    }
    group.appendChild(dot);
  }
  return group;
}

/** Puts each mark's dots in its line's gutter cell and takes stale ones away; leaves what is already right. */
function apply(root: ShadowRoot | HTMLElement, keeper: Keeper): void {
  if (keeper.applying) return;
  keeper.applying = true;
  try {
    const want = new Map<HTMLElement, NoteGutterMark>();
    for (const mark of keeper.marks) {
      const cell = gutterCellFor(root, mark.side, mark.line);
      if (cell && !want.has(cell)) want.set(cell, mark);
    }
    for (const group of root.querySelectorAll<HTMLElement>(`[${NOTE_GUTTER_ATTR}]`)) {
      const cell = group.parentElement;
      const mark = cell ? want.get(cell) : undefined;
      if (!mark || group.getAttribute(NOTE_GUTTER_ATTR) !== signature(mark)) group.remove();
    }
    for (const [cell, mark] of want) {
      if (cell.querySelector(`:scope > [${NOTE_GUTTER_ATTR}]`)) continue;
      cell.appendChild(makeGroup(mark, keeper));
    }
  } finally {
    keeper.applying = false;
  }
}

/**
 * Keeps one file's hidden-note dots in its gutter (`root`: the file's shadow
 * root; `marks`: that file's), and again each time Pierre draws its lines.
 * No marks: takes any away and stops watching.
 */
export function keepNoteGutterMarks(
  root: ShadowRoot | HTMLElement,
  marks: readonly NoteGutterMark[],
  onShow: ((id: string) => void) | undefined
): void {
  let keeper = keepers.get(root);
  if (marks.length === 0) {
    if (keeper) dropNoteGutterMarks(root);
    return;
  }
  if (!keeper) {
    const made: Keeper = {
      marks,
      onShow: { current: onShow },
      observer: new MutationObserver(() => apply(root, made)),
      applying: false,
    };
    keeper = made;
    keepers.set(root, keeper);
    keeper.observer.observe(root, { childList: true, subtree: true });
  }
  keeper.marks = marks;
  keeper.onShow.current = onShow;
  apply(root, keeper);
}

/** Takes a file's dots away (the view let its element go, or no note is hidden). */
export function dropNoteGutterMarks(root: ShadowRoot | HTMLElement): void {
  const keeper = keepers.get(root);
  if (!keeper) return;
  keeper.observer.disconnect();
  keepers.delete(root);
  for (const group of root.querySelectorAll(`[${NOTE_GUTTER_ATTR}]`)) group.remove();
}
