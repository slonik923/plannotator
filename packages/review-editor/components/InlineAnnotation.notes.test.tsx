/**
 * A note in the diff (DOM-gated, DOM_TESTS=1): no Edit or Delete, only
 * Comment and ×; source and author unshown; Comment opens the shared comment
 * box prefilled with the note's text, whose suggested-code field becomes the
 * "Note for Claude" saved as `forClaude`.
 */
import { afterEach, describe, expect, test } from 'bun:test';
import React, { act, createRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { CodeAnnotation, DiffAnnotationMetadata } from '@plannotator/ui/types';
import { InlineAnnotation } from './InlineAnnotation';
import { NoteActionsProvider, type NoteActions } from './noteActions';
import type { ToolbarHostHandle } from './ToolbarHost';
import { buildCommentFromNote } from '../utils/agentWording';

const hasDom = typeof document !== 'undefined';
const hostModule = hasDom ? await import('./ToolbarHost') : null;
let root: Root | null = null;
let host: HTMLElement | null = null;

afterEach(async () => {
  if (root !== null) await act(async () => root?.unmount());
  root = null;
  host?.remove();
  host = null;
  if (hasDom) document.body.replaceChildren();
});

const note: CodeAnnotation = {
  id: 'note-1', type: 'note', kind: 'risk', scope: 'line', filePath: 'refund.ts', lineStart: 2, lineEnd: 2, side: 'new',
  createdAt: 1, text: 'Races with the cache.', source: 'pr-guide', author: 'pr-guide · ch 1',
};
const noteMeta: DiffAnnotationMetadata = {
  annotationId: note.id, type: 'note', noteKind: 'risk', text: note.text, source: note.source, author: note.author, copyText: 'x',
};

function recorder(over: Partial<NoteActions> = {}) {
  const calls = { hidden: [] as string[], shown: [] as string[], revealed: [] as string[], comments: [] as CodeAnnotation[] };
  const actions: NoteActions = {
    hideNote: (id) => { calls.hidden.push(id); },
    showNote: (id) => { calls.shown.push(id); },
    commentFromNote: (noteId, input) => {
      const comment = noteId === note.id ? buildCommentFromNote(note, input, { id: `c${calls.comments.length}`, createdAt: 2 }) : null;
      if (comment) calls.comments.push(comment);
      return !!comment;
    },
    hiddenNoteIds: new Set(),
    statuses: new Map(),
    revealAnnotation: (id) => { calls.revealed.push(id); },
    notes: [note],
    ...over,
  };
  return { calls, actions };
}

async function mount(element: React.ReactElement) {
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => {
    root = createRoot(host!);
    root.render(element);
  });
  return host!;
}

function type(el: HTMLTextAreaElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
  setter.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

describe.skipIf(!hasDom)('a note in the diff', () => {
  test('has only Comment and ×: no Edit, no Delete, no source or author', async () => {
    const { calls, actions } = recorder();
    const edits: string[] = [];
    const el = await mount(
      <NoteActionsProvider value={actions}>
        <InlineAnnotation metadata={noteMeta} onSelect={() => {}} onEdit={(id) => edits.push(id)} onDelete={() => {}} />
      </NoteActionsProvider>,
    );
    expect(el.querySelector('[data-note-kind="risk"]')!.textContent).toBe('Risk');
    expect(el.textContent).not.toContain('pr-guide');
    const labels = [...el.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') ?? b.getAttribute('title') ?? b.textContent);
    expect(labels.some((l) => /edit|delete/i.test(l ?? ''))).toBe(false);
    // Comment and × float over the card's bottom right (shown on hover), so they take no row of their own and stay
    // off the note's first line, which the top right used to cover while the note was selected.
    const comment = el.querySelector<HTMLButtonElement>('[data-note-comment]')!;
    const floating = el.querySelector('[data-note-actions]')!;
    expect(floating.contains(comment)).toBe(true);
    expect(floating.contains(el.querySelector('[data-note-hide]'))).toBe(true);
    expect(floating.className).toContain('absolute');
    expect(floating.className).toContain('bottom-');
    expect(floating.className).not.toMatch(/(^|\s)top-/);
    await act(async () => comment.click());
    expect(edits).toEqual(['note-1']); // the diff view routes a note's edit to the comment box
    await act(async () => el.querySelector<HTMLButtonElement>('[data-note-hide]')!.click());
    expect(calls.hidden).toEqual(['note-1']);
  });

  test('a hidden note is one compact marker; clicking it shows the note again', async () => {
    const { calls, actions } = recorder();
    const el = await mount(
      <NoteActionsProvider value={actions}>
        <InlineAnnotation metadata={{ ...noteMeta, noteCollapsed: true }} onSelect={() => {}} onEdit={() => {}} onDelete={() => {}} />
      </NoteActionsProvider>,
    );
    expect(el.querySelector('.review-comment')).toBeNull();
    await act(async () => el.querySelector<HTMLButtonElement>('[data-hidden-note="note-1"]')!.click());
    expect(calls.shown).toEqual(['note-1']);
  });

  test('its status names the comment made of it, and a click goes there', async () => {
    const { calls, actions } = recorder({ statuses: new Map([['note-1', { state: 'waiting', commentId: 'c9' }]]) });
    const el = await mount(
      <NoteActionsProvider value={actions}>
        <InlineAnnotation metadata={noteMeta} onSelect={() => {}} onEdit={() => {}} onDelete={() => {}} />
      </NoteActionsProvider>,
    );
    const chip = el.querySelector<HTMLButtonElement>('[data-note-status]')!;
    expect(chip.textContent).toBe('Waiting for Claude');
    await act(async () => chip.click());
    expect(calls.revealed).toEqual(['c9']);
  });

  test('a comment made from a note shows where it came from and its note for Claude', async () => {
    const { actions } = recorder();
    const el = await mount(
      <NoteActionsProvider value={actions}>
        <InlineAnnotation
          metadata={{ annotationId: 'c1', type: 'comment', text: 'Mine', fromNote: { id: 'note-1', kind: 'used-by', text: 'x' }, forClaude: 'Keep it short' }}
          onSelect={() => {}} onEdit={() => {}} onDelete={() => {}}
        />
      </NoteActionsProvider>,
    );
    expect(el.querySelector('[data-note-origin]')!.textContent).toBe('From Used by');
    expect(el.querySelector('[data-for-claude]')!.textContent).toBe('For Claude: Keep it short');
  });
});

describe.skipIf(!hasDom)('Ask Claude on a comment waiting for wording', () => {
  const waiting: DiffAnnotationMetadata = { annotationId: 'c1', type: 'comment', fromNote: { id: 'note-1', kind: 'risk', text: 'x' }, forClaude: 'Shorter' };

  test('with a live agent channel, it asks for that one comment and the review stays as it is', async () => {
    const asked: string[] = [];
    const { actions } = recorder({ askClaude: (id) => { asked.push(id); } });
    const el = await mount(
      <NoteActionsProvider value={actions}>
        <InlineAnnotation metadata={waiting} onSelect={() => {}} onEdit={() => {}} onDelete={() => {}} />
      </NoteActionsProvider>,
    );
    await act(async () => el.querySelector<HTMLButtonElement>('[data-ask-claude]')!.click());
    expect(asked).toEqual(['c1']);
  });

  test('without one (no session bridge), there is no button: Send feedback carries the request', async () => {
    const { actions } = recorder();
    const el = await mount(
      <NoteActionsProvider value={actions}>
        <InlineAnnotation metadata={waiting} onSelect={() => {}} onEdit={() => {}} onDelete={() => {}} />
      </NoteActionsProvider>,
    );
    expect(el.querySelector('[data-waiting-for-wording]')).not.toBeNull();
    expect(el.querySelector('[data-ask-claude]')).toBeNull();
  });
});

describe.skipIf(!hasDom)('Comment on a note opens the shared comment box', () => {
  const PATCH = ['diff --git a/refund.ts b/refund.ts', '--- a/refund.ts', '+++ b/refund.ts', '@@ -1,2 +1,3 @@', ' a', '+b', ' c', ''].join('\n');

  test('prefilled with the note text; the suggested-code field is the Note for Claude, saved as forClaude', async () => {
    const { calls, actions } = recorder();
    const added: unknown[] = [];
    const ref = createRef<ToolbarHostHandle>();
    const ToolbarHost = hostModule!.ToolbarHost;
    await mount(
      <NoteActionsProvider value={actions}>
        <ToolbarHost ref={ref} patch={PATCH} filePath="refund.ts" isFocused onLineSelection={() => {}}
          onAddAnnotation={(...args) => added.push(args)} onEditAnnotation={() => {}} />
      </NoteActionsProvider>,
    );
    await act(async () => ref.current!.startCommentFromNote(note));
    const comment = document.querySelector<HTMLTextAreaElement>('textarea')!;
    expect(comment.value).toBe('Races with the cache.');
    const addNote = [...document.querySelectorAll('button')].find((b) => b.textContent?.includes('Add a note for Claude'))!;
    expect([...document.querySelectorAll('button')].some((b) => b.textContent?.includes('Add suggested code'))).toBe(false);
    await act(async () => addNote.click());
    const forClaude = document.querySelector<HTMLTextAreaElement>('textarea[aria-label="Note for Claude"]')!;
    await act(async () => type(forClaude, 'Ask about the lock'));
    await act(async () => type(comment, 'Please lock this.'));
    const submit = [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => !b.disabled && /^(Add|Save|Comment)/.test(b.textContent?.trim() ?? '') && !b.textContent?.includes('note for Claude'))!;
    await act(async () => submit.click());
    expect(added).toEqual([]);
    expect(calls.comments).toHaveLength(1);
    expect(calls.comments[0]).toMatchObject({
      type: 'comment', filePath: 'refund.ts', lineStart: 2, side: 'new', text: 'Please lock this.',
      fromNote: { id: 'note-1', kind: 'risk' }, forClaude: 'Ask about the lock',
    });
  });
});

describe.skipIf(!hasDom)('a file note (file banner)', () => {
  test('no Edit or Delete; Comment opens its edit box prefilled, with a Note for Claude', async () => {
    const { FileCommentCard } = await import('./FileCommentBanner');
    const fileNote: CodeAnnotation = { ...note, id: 'note-1', scope: 'file', lineStart: 0, lineEnd: 0 };
    const { calls, actions } = recorder();
    const el = await mount(
      <NoteActionsProvider value={actions}>
        <FileCommentCard comment={fileNote} isSelected={false} onSelect={() => {}} onEdit={() => {}} onDelete={() => {}} />
      </NoteActionsProvider>,
    );
    expect(el.textContent).not.toContain('pr-guide');
    const labels = [...el.querySelectorAll('button')].map((b) => b.getAttribute('aria-label') ?? b.getAttribute('title') ?? b.textContent);
    expect(labels.some((l) => /^(edit|delete)/i.test(l ?? ''))).toBe(false);
    await act(async () => el.querySelector<HTMLButtonElement>('[data-note-comment]')!.click());
    const body = el.querySelector<HTMLTextAreaElement>('textarea[aria-label="Comment"]')!;
    expect(body.value).toBe('Races with the cache.');
    await act(async () => type(el.querySelector<HTMLTextAreaElement>('textarea[aria-label="Note for Claude"]')!, 'Name the cache'));
    await act(async () => [...el.querySelectorAll('button')].find((b) => b.textContent === 'Save comment')!.click());
    expect(calls.comments[0]).toMatchObject({ text: 'Races with the cache.', forClaude: 'Name the cache', fromNote: { id: 'note-1' } });
  });

  test('drawn like a line note, its kind first and marked as about the whole file', async () => {
    const { FileCommentCard } = await import('./FileCommentBanner');
    const check: CodeAnnotation = { ...note, id: 'note-2', kind: 'check', scope: 'file', lineStart: 0, lineEnd: 0 };
    const el = await mount(
      <NoteActionsProvider value={recorder().actions}>
        <FileCommentCard comment={check} isSelected={false} onSelect={() => {}} onEdit={() => {}} onDelete={() => {}} />
      </NoteActionsProvider>,
    );
    const row = el.querySelector('[data-annotation-type="note"]')!;
    expect(row.getAttribute('data-note-scope')).toBe('file');
    expect(row.querySelector('[data-note-kind]')!.textContent).toBe('Check');
    expect(row.querySelector('[data-note-whole-file]')).not.toBeNull();
    expect(row.querySelector('[data-note-hide]')).not.toBeNull();
  });
});
