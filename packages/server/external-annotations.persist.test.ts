/**
 * Code review's posted annotations (an agent's notes) survive a restart: kept on disk per review target under a
 * temp PLANNOTATOR_DATA_DIR, loaded back by a new handler, re-anchored against the diff on screen, and a repeated
 * POST of the same annotation adds nothing.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createExternalAnnotationHandler } from "./external-annotations";

let dataDir = "";
let previous: string | undefined;
beforeAll(() => {
  dataDir = mkdtempSync(join(tmpdir(), "plannotator-ext-persist-"));
  previous = process.env.PLANNOTATOR_DATA_DIR;
  process.env.PLANNOTATOR_DATA_DIR = dataDir;
});
afterAll(() => {
  if (previous === undefined) delete process.env.PLANNOTATOR_DATA_DIR;
  else process.env.PLANNOTATOR_DATA_DIR = previous;
  rmSync(dataDir, { recursive: true, force: true });
});

const PATCH = ["diff --git a/src/a.ts b/src/a.ts", "--- a/src/a.ts", "+++ b/src/a.ts", "@@ -1,2 +1,3 @@", " const a = 1;", "+const b = 2;", " const c = 3;", ""].join("\n");
const PUSHED = PATCH.replace("+const b = 2;", "+const b = 20;");
const URL_BASE = "http://localhost/api/external-annotations";

function server(key: () => string | null, patch: () => string) {
  const handler = createExternalAnnotationHandler("review", { persist: { key, patch } });
  const call = async (method: string, query = "", body?: unknown) => {
    const res = await handler.handle(
      new Request(URL_BASE + query, { method, ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) }),
      new URL(URL_BASE + query),
    );
    return (await res!.json()) as { ids?: string[]; annotations?: Array<Record<string, unknown>> };
  };
  return { all: async () => (await call("GET")).annotations ?? [], post: (body: unknown) => call("POST", "", body), call };
}

const note = { source: "pr-guide", type: "note", kind: "risk", filePath: "src/a.ts", lineStart: 2, lineEnd: 2, text: "Races." };

describe("posted annotations across a restart", () => {
  test("posting the same note again returns its id and adds nothing", async () => {
    const s = server(() => "pr-idempotent", () => PATCH);
    const first = await s.post(note);
    const again = await s.post({ annotations: [note, note] });
    expect(again.ids).toEqual([first.ids![0], first.ids![0]]);
    expect(await s.all()).toHaveLength(1);
  });

  test("a restarted server loads the target's notes with the same ids; another target starts empty", async () => {
    const before = server(() => "pr-restart", () => PATCH);
    const { ids } = await before.post(note);
    const after = server(() => "pr-restart", () => PATCH);
    expect((await after.all()).map((a) => a.id)).toEqual(ids!);
    // The agent posting again on the restarted session changes nothing.
    await after.post(note);
    expect(await after.all()).toHaveLength(1);
    expect(await server(() => "pr-other", () => PATCH).all()).toEqual([]);
  });

  test("PATCH and DELETE reach the stored copy", async () => {
    const s = server(() => "pr-edit", () => PATCH);
    const { ids } = await s.post({ annotations: [note, { ...note, lineStart: 1, lineEnd: 1, text: "Other." }] });
    await s.call("PATCH", `?id=${ids![0]}`, { text: "Races with the cache." });
    await s.call("DELETE", `?id=${ids![1]}`);
    const reloaded = await server(() => "pr-edit", () => PATCH).all();
    expect(reloaded.map((a) => [a.id, a.text])).toEqual([[ids![0], "Races with the cache."]]);
  });

  test("a note whose text moved a few lines (or into a renamed file) follows it instead of going outdated", async () => {
    const s1 = server(() => "pr-moved", () => PATCH);
    await s1.post(note);
    const shifted = ["diff --git a/src/a.ts b/src/b.ts", "rename from src/a.ts", "rename to src/b.ts", "--- a/src/a.ts", "+++ b/src/b.ts", "@@ -1,2 +1,5 @@", "+// one", "+// two", " const a = 1;", "+const b = 2;", " const c = 3;", ""].join("\n");
    const reloaded = await server(() => "pr-moved", () => shifted).all();
    expect(reloaded.map((a) => [a.filePath, a.lineStart, a.outdated === true])).toEqual([["src/b.ts", 4, false]]);
  });

  test("a note whose lines changed since comes back outdated; one on unchanged lines does not", async () => {
    const s = server(() => "pr-anchor", () => PATCH);
    await s.post({ annotations: [note, { ...note, lineStart: 3, lineEnd: 3, text: "Fine." }] });
    const reloaded = await server(() => "pr-anchor", () => PUSHED).all();
    expect(reloaded.map((a) => [a.lineStart, a.outdated === true])).toEqual([[2, true], [3, false]]);
  });

  test("switching the review target swaps the notes in place", async () => {
    let key = "pr-one";
    const s = server(() => key, () => PATCH);
    await s.post(note);
    key = "pr-two";
    expect(await s.all()).toEqual([]);
    await s.post({ ...note, text: "Only on two." });
    key = "pr-one";
    expect((await s.all()).map((a) => a.text)).toEqual(["Races."]);
  });
});
