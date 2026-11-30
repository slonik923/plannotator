import type { CodeAnnotation } from '@plannotator/ui/types';
import { isAwaitingWording, noteKindLabel } from '@plannotator/ui/utils/noteAnnotations';

/**
 * Comments made from a note can wait for the agent's wording (an empty body,
 * or a "Note for Claude"). The agent answers by POSTing a `type: 'comment'`
 * annotation with `replaces: <draft id>`; this swaps that answer in for the
 * draft, in the draft's place, keeping the draft's `fromNote` and dropping its
 * `forClaude` so the answer is postable. A `replaces` that names no draft the
 * session holds leaves the answer as an ordinary external annotation.
 */
export function applyAgentWordings(
  local: CodeAnnotation[],
  external: CodeAnnotation[]
): { local: CodeAnnotation[]; external: CodeAnnotation[] } {
  if (!external.some((a) => a.replaces)) return { local, external };
  const localIds = new Set(local.map((a) => a.id));
  const answers = new Map<string, CodeAnnotation>();
  for (const answer of external) {
    // The latest answer for a draft wins.
    if (answer.replaces && localIds.has(answer.replaces)) answers.set(answer.replaces, answer);
  }
  if (answers.size === 0) return { local, external };
  const swapped = local.map((draft) => {
    const answer = answers.get(draft.id);
    if (!answer) return draft;
    const { forClaude: _dropped, ...rest } = answer;
    return {
      ...rest,
      ...(draft.fromNote ? { fromNote: draft.fromNote } : {}),
    };
  });
  return {
    local: swapped,
    // Every answer for a held draft is spent, an older one too.
    external: external.filter((a) => !(a.replaces && answers.has(a.replaces))),
  };
}

function location(ann: CodeAnnotation): string {
  const scope = ann.scope ?? 'line';
  if (scope === 'general') return 'the whole review';
  if (scope === 'file' || ann.lineStart <= 0) return `\`${ann.filePath}\``;
  const lines =
    ann.lineEnd > ann.lineStart ? `${ann.lineStart}-${ann.lineEnd}` : `${ann.lineStart}`;
  return `\`${ann.filePath}:${lines}\` (${ann.side === 'old' ? 'old' : 'new'} side)`;
}

function quote(text: string): string {
  return text
    .trim()
    .split('\n')
    .map((line) => `> ${line}`)
    .join('\n');
}

export const WORDING_HEADING = 'Comments waiting for your wording';

/**
 * The agent's part of the feedback for comments that wait for its wording:
 * each with the note it came from, the reviewer's draft and instruction, and
 * how to answer (POST the final comment with `replaces`). '' when none wait.
 */
export function exportWordingRequests(annotations: CodeAnnotation[], origin: string): string {
  const waiting = annotations.filter(isAwaitingWording);
  if (waiting.length === 0) return '';
  let output = `# ${WORDING_HEADING}\n\n`;
  output +=
    'The reviewer turned these notes into review comments and wants you to word them. ' +
    'They are not posted until you answer. For each one, POST the final comment to ' +
    `\`${origin}/api/external-annotations\` as \`type: "comment"\` on the same \`filePath\`, ` +
    '`lineStart`, `lineEnd`, `side` and `scope`, with the final text in `text` and ' +
    '`"replaces": "<draft id>"`. The review swaps your comment in for the draft; the reviewer posts it.\n\n';
  waiting.forEach((ann, i) => {
    const kind = noteKindLabel(ann.fromNote?.kind);
    output += `## ${i + 1}. ${location(ann)}\n\n`;
    output += `Draft id: \`${ann.id}\`\n\n`;
    if (ann.fromNote?.text.trim())
      output += `From ${kind} note:\n\n${quote(ann.fromNote.text)}\n\n`;
    if (ann.text?.trim()) output += `Reviewer's draft:\n\n${quote(ann.text)}\n\n`;
    else output += "Reviewer's draft: (empty: write the comment)\n\n";
    if (ann.forClaude?.trim()) output += `Note for Claude: ${ann.forClaude.trim()}\n\n`;
    const body = JSON.stringify({
      source: 'claude-code',
      type: 'comment',
      scope: ann.scope ?? 'line',
      ...(ann.scope === 'general' ? {} : { filePath: ann.filePath }),
      ...((ann.scope ?? 'line') === 'line'
        ? { lineStart: ann.lineStart, lineEnd: ann.lineEnd, side: ann.side }
        : {}),
      text: '<final comment>',
      replaces: ann.id,
    });
    output += `\`\`\`sh\ncurl -s ${origin}/api/external-annotations -H 'Content-Type: application/json' -d '${body}'\n\`\`\`\n\n`;
  });
  return output.trimEnd() + '\n';
}

/**
 * A comment made from a note ("Comment" on the note): the note's file, lines,
 * side and scope, the reviewer's own words (may be empty) and their note for
 * Claude (may be empty), linked to the note. Null when both are empty. The
 * note itself is untouched.
 */
export function buildCommentFromNote(
  note: CodeAnnotation,
  input: { text: string; forClaude: string },
  meta: { author?: string; createdAt: number; id: string },
): CodeAnnotation | null {
  const text = input.text.trim();
  const forClaude = input.forClaude.trim();
  if (!text && !forClaude) return null;
  return {
    id: meta.id,
    type: 'comment',
    scope: note.scope ?? 'line',
    filePath: note.filePath,
    lineStart: note.lineStart,
    lineEnd: note.lineEnd,
    side: note.side,
    ...(text ? { text } : {}),
    fromNote: { id: note.id, ...(note.kind ? { kind: note.kind } : {}), text: note.text ?? '' },
    ...(forClaude ? { forClaude } : {}),
    createdAt: meta.createdAt,
    ...(meta.author ? { author: meta.author } : {}),
  };
}
