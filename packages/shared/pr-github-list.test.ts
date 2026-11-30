import { describe, expect, test } from "bun:test";
import { fetchGhPRList } from "./pr-github";
import type { GithubPRRef, PRRuntime } from "./pr-types";

const ref: GithubPRRef = { platform: "github", host: "github.com", owner: "acme", repo: "ledger", number: 2 };
const row = (number: number, state = "OPEN") => ({
  number,
  title: `PR ${number}`,
  author: { login: "ann" },
  url: `https://github.com/acme/ledger/pull/${number}`,
  baseRefName: "main",
  state,
});

/** A gh that answers each call from `answer`, and records the calls. */
function fakeGh(answer: (args: string[]) => unknown): { runtime: PRRuntime; calls: string[][] } {
  const calls: string[][] = [];
  return {
    calls,
    runtime: {
      async runCommand(_cmd, args) {
        calls.push(args);
        const out = answer(args);
        return out === undefined
          ? { stdout: "", stderr: "not found", exitCode: 1 }
          : { stdout: JSON.stringify(out), stderr: "", exitCode: 0 };
      },
    },
  };
}

const flag = (args: string[], name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);

describe("the PR switcher's list", () => {
  test("without a query: review requested from me, then mine, then the newest, each PR once", async () => {
    const { runtime } = fakeGh((args) => {
      if (flag(args, "--search") === "review-requested:@me") return [row(7), row(5)];
      if (flag(args, "--author") === "@me") return [row(9), row(7)];
      return [row(12, "MERGED"), row(9), row(3)];
    });
    const list = await fetchGhPRList(runtime, ref);
    expect(list.map((pr) => [pr.number, pr.reason ?? null, pr.state])).toEqual([
      [7, "review-requested", "open"],
      [5, "review-requested", "open"],
      [9, "authored", "open"],
      [12, null, "merged"],
      [3, null, "open"],
    ]);
  });

  test("a query searches every PR on GitHub", async () => {
    const { runtime, calls } = fakeGh(() => [row(40, "CLOSED")]);
    const list = await fetchGhPRList(runtime, ref, { query: "  vesting meter " });
    expect(list.map((pr) => pr.number)).toEqual([40]);
    expect(calls).toHaveLength(1);
    expect(flag(calls[0], "--search")).toBe("vesting meter");
    expect(flag(calls[0], "--state")).toBe("all");
  });

  test("a number, with or without #, is that PR first, then what the search found", async () => {
    const { runtime } = fakeGh((args) => (args[1] === "view" ? (args[2] === "1205" ? row(1205) : undefined) : [row(11205), row(1205)]));
    expect((await fetchGhPRList(runtime, ref, { query: "#1205" })).map((pr) => pr.number)).toEqual([1205, 11205]);
    const missing = fakeGh((args) => (args[1] === "view" ? undefined : []));
    expect(await fetchGhPRList(missing.runtime, ref, { query: "1" })).toEqual([]);
  });

  test("a failing gh call leaves that part out instead of failing the list", async () => {
    const { runtime } = fakeGh((args) => (flag(args, "--search") ? undefined : [row(1)]));
    expect((await fetchGhPRList(runtime, ref)).map((pr) => pr.number)).toEqual([1]);
  });
});
