#!/usr/bin/env bun
// Turn a pr-guide working folder into what Plannotator reads: a guide (chapters with their hunk ranges and
// attention) and the notes to post to a review session (chapter notes, used-by rows, and each "look closely" item
// as a `check` note).
//
//   bun scripts/fork/pr-guide-import.mjs <pr-guide dir> --out <dir> [--title "..."]
//     [--import --pr <url> --head <sha>]   save the guide for `plannotator review` (guide import)
//     [--post <session url>]               post the notes to a running review session
//
// Fork-only: pr-guide is our skill, not upstream's.
import { readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join, basename } from 'path';
import { execFileSync } from 'child_process';

const args = process.argv.slice(2);
const dir = args[0];
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const flag = (name) => args.includes(name);
if (!dir || !opt('--out')) {
  console.error('usage: pr-guide-import.mjs <pr-guide dir> --out <dir> [--title ...] [--import --pr <url> --head <sha>] [--post <session url>]');
  process.exit(2);
}
const out = opt('--out');
const read = (f) => JSON.parse(readFileSync(join(dir, f), 'utf8'));
const final = read('guide.final.json');
const files = read('hunks.json');
const pr = read('pr.json');
const hunks = new Map(files.flatMap((f) => f.hunks.map((h) => [h.id, h])));

const isTest = (path) => /(\.|\/)(test|spec)\.[cm]?[jt]sx?$|\/__tests__\/|\/__snapshots__\/|\.snap$/.test(path);

// --- The guide: one section per chapter, each file with the ranges its hunks cover ---
// A hunk with no lines (a file renamed and not changed) covers no line: null, and the file is listed whole.
function hunkRange(h) {
  const lines = h.lines ?? [];
  const newCount = lines.filter((l) => l.t === ' ' || l.t === '+').length;
  if (newCount > 0 && h.newStart >= 1) return { side: 'new', start: h.newStart, end: h.newStart + newCount - 1 };
  const oldCount = lines.filter((l) => l.t === ' ' || l.t === '-').length;
  if (oldCount > 0 && h.oldStart >= 1) return { side: 'old', start: h.oldStart, end: h.oldStart + oldCount - 1 };
  return null;
}
const sections = final.chapters.map((ch) => {
  const byFile = new Map();
  for (const id of ch.hunks) {
    const h = hunks.get(id);
    if (!h) throw new Error(`chapter "${ch.title}" names unknown hunk ${id}`);
    const f = byFile.get(h.path) ?? { file: h.path, adds: 0, dels: 0, ranges: [] };
    const range = hunkRange(h);
    f.adds += h.adds; f.dels += h.dels;
    if (range) f.ranges.push(range);
    byFile.set(h.path, f);
  }
  const level = ch.attention ?? 'normal';
  return {
    title: ch.title.match(/^\d+\./) ? ch.title : `${final.chapters.indexOf(ch) + 1}. ${ch.title}`,
    // pr-guide's own chapters ("Generated files", "Remaining changes") carry an explanation and no goal, and
    // `guide import` refuses a chapter without an overview.
    overview: [ch.goal, ch.explanation, ch.title].find((t) => typeof t === 'string' && t.trim()),
    diffs: [...byFile.values()].map((f) => ({ file: f.file, summary: `${isTest(f.file) ? 'test' : 'source'}, ${f.adds || f.dels ? `+${f.adds} −${f.dels}` : 'renamed, no changes'}`, ...(f.ranges.length ? { ranges: f.ranges } : {}) })),
    attention: { level, ...(ch.attentionReason ? { reason: ch.attentionReason } : {}) },
  };
});
// --- The overview: pr-guide's summary and steps, and its flow as a Mermaid flowchart above the chapters ---
// The same drawing as pr-guide's own mermaidFlow (new parts filled green), plus a `chapter:N` link on each box that
// belongs to a chapter, so a click on it opens that chapter.
function mermaidFlow(flow) {
  if (!flow?.nodes?.length) return '';
  const ids = new Map(flow.nodes.map((n, i) => [n.id, `n${i}`]));
  const esc = (s) => String(s).replace(/"/g, '#quot;').replace(/[<>]/g, '');
  const lines = ['flowchart LR'];
  for (const n of flow.nodes) {
    // No leading "+": Mermaid reads "+ text" as a Markdown list item.
    const ch = n.chapter ? ` · ${String(n.chapter).padStart(2, '0')}` : '';
    lines.push(`  ${ids.get(n.id)}["${esc(n.label + ch)}"]`);
  }
  for (const e of flow.edges ?? []) {
    if (!ids.has(e.from) || !ids.has(e.to)) continue;
    const label = e.label ? `|"${esc(e.label)}"|` : '';
    lines.push(`  ${ids.get(e.from)} -->${label} ${ids.get(e.to)}`);
  }
  const added = flow.nodes.filter((n) => n.added).map((n) => ids.get(n.id));
  if (added.length) {
    lines.push('  classDef added fill:#e6f4ea,stroke:#2d8a4e,color:#14361f');
    lines.push(`  class ${added.join(',')} added`);
  }
  for (const n of flow.nodes) {
    if (n.chapter >= 1 && n.chapter <= sections.length) lines.push(`  click ${ids.get(n.id)} "chapter:${n.chapter}"`);
  }
  return lines.join('\n');
}
const overviewText = [
  final.summary?.trim(),
  (final.steps ?? []).filter((x) => x?.trim()).map((x, i) => `${i + 1}. ${x.trim()}`).join('\n'),
  final.flow?.caption?.trim() && `*${final.flow.caption.trim()}*`,
].filter(Boolean).join('\n\n');
const flowchart = mermaidFlow(final.flow);
const overview = overviewText || flowchart
  ? { text: overviewText || 'How the change flows:', ...(flowchart ? { diagram: { kind: 'mermaid', source: flowchart } } : {}) }
  : undefined;

const guide = {
  title: opt('--title') ?? `#${pr.number} ${pr.title}`,
  intent: 'Review guide from the pr-guide skill: chapters in dependency order with attention, typed notes and used-by facts as annotations.',
  ...(overview ? { overview } : {}),
  sections,
};

// --- Notes ---
const note = (source, filePath, line, kind, text) => ({ source, scope: 'line', filePath, lineStart: line, lineEnd: line, side: 'new', type: 'note', kind, text });
const fileNote = (source, filePath, kind, text) => ({ source, scope: 'file', filePath, lineStart: 0, lineEnd: 0, type: 'note', kind, text });
const notes = [];
for (const ch of final.chapters) {
  for (const n of ch.notes ?? []) {
    const h = hunks.get(n.hunk);
    if (!h) throw new Error(`note on unknown hunk ${n.hunk}`);
    notes.push(note('pr-guide', h.path, n.line, n.kind, n.text));
  }
}
const uniq = (xs) => [...new Set(xs)].sort();
for (const u of final.usage ?? []) {
  const inPR = uniq(u.inside.filter((i) => !i.test).map((i) => basename(i.path)));
  const tests = uniq(u.inside.filter((i) => i.test).map((i) => basename(i.path)));
  let text = `\`${u.name}\` — this PR: ${inPR.join(', ')}${tests.length ? `; tests ${tests.join(', ')}` : ''}`;
  if (u.outsideCount) text += ` · existing code: ${u.outsideCount}`;
  if (u.clashes?.length) text += ` · same name elsewhere: ${u.clashes.map((c) => c.path).join(', ')}`;
  notes.push(note('pr-guide-usage', u.path, u.line, 'used-by', `${text}.`));
}

// "Look closely" items: on the line that defines the first `identifier` they name, else the first added line using
// it, else on the chapter's main file as a whole.
function anchorCheck(item) {
  const ch = final.chapters[item.chapter - 1];
  if (!ch) throw new Error(`focus item names chapter ${item.chapter}, which does not exist`);
  const names = [...item.text.matchAll(/`([A-Za-z_$][\w$]*)`/g)].map((m) => m[1]);
  const added = ch.hunks.flatMap((id) => {
    const h = hunks.get(id);
    return h.lines.filter((l) => l.t === '+' && l.n).map((l) => ({ path: h.path, line: l.n, s: l.s }));
  });
  for (const name of names) {
    const def = new RegExp(`(function\\s+|(const|let|var|class|type|interface)\\s+)${name.replace(/\$/g, '\\$')}\\b|\\b${name.replace(/\$/g, '\\$')}\\s*[:=]\\s*(async\\s*)?\\(`);
    const hit = added.find((a) => def.test(a.s)) ?? added.find((a) => new RegExp(`\\b${name.replace(/\$/g, '\\$')}\\b`).test(a.s));
    if (hit) return { path: hit.path, line: hit.line };
  }
  const main = [...ch.hunks.map((id) => hunks.get(id))].sort((a, b) => b.adds + b.dels - (a.adds + a.dels))[0];
  return { path: main.path, line: 0 };
}
for (const item of final.focus ?? []) {
  const at = anchorCheck(item);
  notes.push(at.line ? note('pr-guide', at.path, at.line, 'check', item.text) : fileNote('pr-guide', at.path, 'check', item.text));
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'guide.json'), JSON.stringify(guide, null, 1));
writeFileSync(join(out, 'notes.json'), JSON.stringify({ annotations: notes }, null, 1));
writeFileSync(join(out, 'pr.patch'), readFileSync(join(dir, 'diff.patch')));
const count = (k) => notes.filter((n) => n.kind === k).length;
console.log(`${sections.length} chapters${overview?.diagram ? ', a flowchart' : ''}, ${notes.length} notes (${count('check')} check, ${count('used-by')} used-by) -> ${out}`);
for (const n of notes.filter((n) => n.kind === 'check')) console.log(`  check on ${n.scope === 'file' ? 'whole file' : `line ${n.lineStart}`} of ${n.filePath}`);

if (flag('--import')) {
  const prUrl = opt('--pr') ?? pr.url;
  const head = opt('--head') ?? pr.headRefOid;
  const hook = join(import.meta.dir, '..', '..', 'apps', 'hook', 'server', 'index.ts');
  execFileSync('bun', [hook, 'guide', 'import', '--guide', join(out, 'guide.json'), '--patch', join(out, 'pr.patch'), '--pr', prUrl, '--head', head], { stdio: 'inherit' });
}
const session = opt('--post');
if (session) {
  const res = await fetch(new URL('/api/external-annotations', session), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ annotations: notes }) });
  console.log(`posted: ${res.status} ${(await res.text()).slice(0, 120)}`);
}
