import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { ensureFullStackMergeBase } from "./pr-stack";
import type { ReviewGitRuntime } from "./review-core";

const root = mkdtempSync(join(tmpdir(), "pn-shallow-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const env = { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t", GIT_CONFIG_NOSYSTEM: "1", HOME: root };
const git = (cwd: string, ...args: string[]) => {
  const out = Bun.spawnSync(["git", ...args], { cwd, env });
  if (out.exitCode !== 0) throw new Error(`git ${args.join(" ")}: ${out.stderr.toString()}`);
  return out.stdout.toString().trim();
};

const calls: string[][] = [];
const runtime = {
  async runGit(args: string[], options?: { cwd?: string }) {
    calls.push(args);
    const out = Bun.spawnSync(["git", ...args], { cwd: options?.cwd, env });
    return { stdout: out.stdout.toString(), stderr: out.stderr.toString(), exitCode: out.exitCode ?? 1 };
  },
} as unknown as ReviewGitRuntime;

/** An origin whose main moved on 150 commits past the stack's fork point, and a depth-1 clone of it like a PR checkout. */
function shallowCheckout(): string {
  const origin = join(root, "origin");
  git(root, "init", "-q", "-b", "main", origin);
  git(origin, "commit", "-q", "--allow-empty", "-m", "fork point");
  git(origin, "checkout", "-q", "-b", "stack");
  git(origin, "commit", "-q", "--allow-empty", "-m", "stack layer");
  git(origin, "checkout", "-q", "main");
  for (let i = 0; i < 150; i++) git(origin, "commit", "-q", "--allow-empty", "-m", `main ${i}`);
  const clone = join(root, "clone");
  git(root, "clone", "-q", "--depth", "1", "--branch", "main", `file://${origin}`, clone);
  git(clone, "fetch", "-q", "--depth", "1", "origin", "stack");
  git(clone, "checkout", "-q", "FETCH_HEAD");
  return clone;
}

describe("the full-stack diff in a shallow PR checkout", () => {
  test("deepens the default branch until the merge base is there", async () => {
    const clone = shallowCheckout();
    // The PR head's own history must reach the fork point, as a PR checkout's does.
    git(clone, "fetch", "-q", "--deepen", "5", "origin", "stack");
    expect(() => git(clone, "merge-base", "origin/main", "HEAD")).toThrow();
    await ensureFullStackMergeBase(runtime, "origin/main", "main", clone);
    expect(git(clone, "merge-base", "origin/main", "HEAD")).toBe(git(join(root, "origin"), "rev-parse", "main~150"));
    expect(calls.filter((args) => args[0] === "fetch").map((args) => args[2])).toEqual(["--deepen=100", "--deepen=500"]);
  });

  test("does nothing when the merge base already exists", async () => {
    calls.length = 0;
    await ensureFullStackMergeBase(runtime, "origin/main", "main", join(root, "clone"));
    expect(calls.some((args) => args[0] === "fetch")).toBe(false);
  });
});
