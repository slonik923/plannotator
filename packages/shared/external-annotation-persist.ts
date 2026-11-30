/**
 * External annotations kept on disk per review target (the PR, or the local
 * Git target), so annotations an agent or tool posted (`source` set) survive
 * a restart of the review server without being posted again, and without the
 * draft dialog offering them back.
 *
 * Stored under `<data dir>/external-annotations/<target key>.json`, keyed like
 * the review drafts (`prDraftTargetKey` / the local target key). Each record
 * keeps the text of the diff lines a line annotation was posted on
 * (`anchorText`), read from the patch on screen then; on load, one whose lines
 * now read differently (or are gone from the patch) comes back `outdated`.
 *
 * Runtime-agnostic: node:fs and node:path only; shared by both servers.
 */

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs';
import { join } from 'path';
import { parseDiffToFiles } from '@plannotator/core/diff-files';
import { getPlannotatorDataDir } from './data-dir';

export interface PersistedExternalAnnotation {
  annotation: Record<string, unknown> & { id: string };
  /** The annotation's diff lines as they read when it was stored (line annotations only). */
  anchorText?: string;
}

function storeDir(): string {
  const dir = join(getPlannotatorDataDir(), 'external-annotations');
  mkdirSync(dir, { recursive: true });
  return dir;
}

function storePath(key: string): string {
  return join(storeDir(), `${key.replace(/[^\w.-]/g, '_')}.json`);
}

/** Every line of one side of one file's patch, by line number. */
function sideLines(filePatch: string, side: "old" | "new"): Map<number, string> {
  const lines = new Map<number, string>();
  let oldLine = 0;
  let newLine = 0;
  let inHunk = false;
  for (const raw of filePatch.split("\n")) {
    const header = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw);
    if (header) {
      oldLine = Number(header[1]);
      newLine = Number(header[2]);
      inHunk = true;
      continue;
    }
    if (!inHunk) continue;
    const marker = raw[0];
    const body = raw.slice(1);
    if (marker === " ") {
      lines.set(side === "old" ? oldLine : newLine, body);
      oldLine += 1;
      newLine += 1;
    } else if (marker === "-") {
      if (side === "old") lines.set(oldLine, body);
      oldLine += 1;
    } else if (marker === "+") {
      if (side === "new") lines.set(newLine, body);
      newLine += 1;
    } else if (marker !== "\\") {
      inHunk = false;
    }
  }
  return lines;
}

/** Lines `start..end` of one side of one file's patch, or null when any is outside its hunks. */
export function readPatchSideLines(
  rawPatch: string,
  filePath: string,
  side: "old" | "new",
  start: number,
  end: number,
): string | null {
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start) return null;
  const file = parseDiffToFiles(rawPatch).find((f) => f.path === filePath || f.oldPath === filePath);
  if (!file) return null;
  const lines = sideLines(file.patch, side);
  const out: string[] = [];
  for (let n = start; n <= end; n += 1) {
    const line = lines.get(n);
    if (line === undefined) return null;
    out.push(line);
  }
  return out.join("\n");
}

/** How far from its recorded line an annotation is looked for by its text. */
const TEXT_SEARCH_LINES = 50;

/**
 * Where an annotation's recorded text reads in `rawPatch` now: its own lines,
 * else the nearest place within ±50 lines whose lines equal it (each compared
 * trimmed); a renamed file is followed to its new path. Null when not found or
 * the text is too plain to name a place (a lone `}`).
 */
export function relocateByText(
  annotation: Record<string, unknown>,
  anchorText: string,
  rawPatch: string,
): { filePath: string; lineStart: number; lineEnd: number } | null {
  const want = anchorText.split("\n").map((line) => line.trim());
  if (want.every((line) => !/\w{3,}/.test(line))) return null;
  const files = parseDiffToFiles(rawPatch);
  const file = files.find((f) => f.path === annotation.filePath) ?? files.find((f) => f.oldPath === annotation.filePath);
  if (!file) return null;
  const lines = sideLines(file.patch, annotation.side === "old" ? "old" : "new");
  const origin = annotation.lineStart as number;
  const matchesAt = (start: number) => want.every((line, i) => lines.get(start + i)?.trim() === line);
  for (let distance = 0; distance <= TEXT_SEARCH_LINES; distance += 1) {
    for (const start of distance === 0 ? [origin] : [origin - distance, origin + distance]) {
      if (start >= 1 && matchesAt(start)) return { filePath: file.path, lineStart: start, lineEnd: start + want.length - 1 };
    }
  }
  return null;
}

function isLineAnnotation(a: Record<string, unknown>): boolean {
  return (
    (a.scope ?? 'line') === 'line' &&
    typeof a.filePath === 'string' &&
    typeof a.lineStart === 'number' &&
    typeof a.lineEnd === 'number'
  );
}

/** The anchor to keep with an annotation: its lines' text in `rawPatch`, when it is a line annotation on them. */
export function anchorOf(
  annotation: Record<string, unknown>,
  rawPatch: string | undefined
): string | undefined {
  if (!rawPatch || !isLineAnnotation(annotation)) return undefined;
  const side = annotation.side === 'old' ? 'old' : 'new';
  return (
    readPatchSideLines(
      rawPatch,
      annotation.filePath as string,
      side,
      annotation.lineStart as number,
      annotation.lineEnd as number
    ) ?? undefined
  );
}

/**
 * The annotations stored for `key`, re-anchored against `rawPatch`: a line
 * annotation whose stored lines no longer read the same there comes back
 * `outdated: true` (kept, never moved). Missing or unreadable: none.
 */
export function loadExternalAnnotations(
  key: string,
  rawPatch: string | undefined
): Array<Record<string, unknown> & { id: string }> {
  let records: PersistedExternalAnnotation[];
  try {
    const parsed = JSON.parse(readFileSync(storePath(key), 'utf-8')) as { annotations?: unknown };
    records = Array.isArray(parsed.annotations)
      ? (parsed.annotations as PersistedExternalAnnotation[])
      : [];
  } catch {
    return [];
  }
  return records
    .filter(
      (r) => r && typeof r === 'object' && r.annotation && typeof r.annotation.id === 'string'
    )
    .map((r) => {
      const a = r.annotation;
      if (r.anchorText === undefined || a.outdated === true || !rawPatch) return a;
      if (anchorOf(a, rawPatch) === r.anchorText) return a;
      // Its lines read differently there: its own text, found nearby (a renamed file followed), places it.
      const placed = relocateByText(a, r.anchorText, rawPatch);
      return placed ? { ...a, ...placed } : { ...a, outdated: true };
    });
}

/**
 * Stores `annotations` for `key` (replacing what was there), each with its
 * anchor: the one recorded before when it is still the same annotation, else
 * read from `rawPatch` now. An empty list removes nothing but writes an empty
 * store, so a cleared session stays cleared.
 */
export function saveExternalAnnotations(
  key: string,
  annotations: ReadonlyArray<Record<string, unknown> & { id: string }>,
  rawPatch: string | undefined,
  previous?: ReadonlyMap<string, string | undefined>
): Map<string, string | undefined> {
  const anchors = new Map<string, string | undefined>();
  const records: PersistedExternalAnnotation[] = annotations.map((annotation) => {
    const anchorText = previous?.has(annotation.id)
      ? previous.get(annotation.id)
      : anchorOf(annotation, rawPatch);
    anchors.set(annotation.id, anchorText);
    return { annotation: { ...annotation }, ...(anchorText !== undefined ? { anchorText } : {}) };
  });
  const path = storePath(key);
  const tmp = `${path}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify({ version: 1, annotations: records }));
  renameSync(tmp, path);
  return anchors;
}

/** The anchors recorded for `key` (to carry over when the store is written again). */
export function storedAnchors(key: string): Map<string, string | undefined> {
  const anchors = new Map<string, string | undefined>();
  try {
    const parsed = JSON.parse(readFileSync(storePath(key), 'utf-8')) as {
      annotations?: PersistedExternalAnnotation[];
    };
    for (const r of parsed.annotations ?? [])
      if (r?.annotation?.id) anchors.set(r.annotation.id, r.anchorText);
  } catch {
    // none
  }
  return anchors;
}

/** What the persistence needs of a store (`AnnotationStore` from @plannotator/core/external-annotation). */
interface PersistableStore {
  add(items: Array<Record<string, unknown> & { id: string }>): unknown;
  clearAll(): number;
  getAll(): Array<Record<string, unknown> & { id: string }>;
  onMutation(listener: (event: unknown) => void): () => void;
}

/**
 * Keeps a review server's external annotations on disk for the current
 * target. `key` names the target now (null: nothing is kept); `patch` is the
 * diff on screen. Loads the target's annotations at once, writes on every
 * change, and on `sync()` (called before each request) follows a target
 * switch: the old target's annotations leave the store, the new one's come in.
 * Nothing is read until the first `sync()`.
 */
export function attachExternalAnnotationPersistence(
  store: PersistableStore,
  options: { key: () => string | null; patch: () => string | undefined },
): { sync: () => void } {
  let currentKey: string | null = null;
  let anchors = new Map<string, string | undefined>();
  let loading = false;
  const readPatch = (): string | undefined => {
    try {
      return options.patch();
    } catch {
      return undefined;
    }
  };
  const write = () => {
    if (loading || currentKey === null) return;
    try {
      anchors = saveExternalAnnotations(currentKey, store.getAll(), readPatch(), anchors);
    } catch {
      // Best effort: the session keeps working from memory.
    }
  };
  store.onMutation(write);
  const sync = () => {
    let key: string | null;
    try {
      key = options.key();
    } catch {
      key = null;
    }
    if (key === currentKey) return;
    loading = true;
    try {
      if (currentKey !== null) store.clearAll();
      currentKey = key;
      anchors = key ? storedAnchors(key) : new Map();
      if (key) store.add(loadExternalAnnotations(key, readPatch()));
    } finally {
      loading = false;
    }
  };
  // The first request loads the target: a server builds this before its own diff state exists.
  return { sync };
}
