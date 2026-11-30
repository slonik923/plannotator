import type { CodeAnnotation } from '@plannotator/ui/types';
import type { NoteStatus } from '@plannotator/ui/utils/noteAnnotations';
import { createContext, useContext } from 'react';

/**
 * What the agent's notes can do, from wherever a note is drawn (inline diff
 * card, file banner, guide chapter list), without threading props through
 * every diff surface. App provides it; absent (a host that draws no notes,
 * a test), notes show without their actions.
 */
export interface NoteActions {
  /** Hide one note: it leaves a compact marker on its line. */
  hideNote: (id: string) => void;
  /** Show a note hidden one by one again. */
  showNote: (id: string) => void;
  /** Make a postable comment from a note, on its file/line/side; the note stays. */
  commentFromNote: (noteId: string, input: { text: string; forClaude: string }) => boolean;
  /** Notes hidden one by one. */
  hiddenNoteIds: ReadonlySet<string>;
  /** Each note's status from the comments made of it (`noteStatuses`). */
  statuses: ReadonlyMap<string, NoteStatus>;
  /** Go to an annotation (the comment a note's status names). */
  revealAnnotation: (id: string) => void;
  /**
   * "Ask Claude" on a comment waiting for the agent's wording: sends just that request to the session's agent
   * (Ask this session), the review staying open; the agent answers with a `replaces` POST. Absent when the session
   * has no live agent channel (no session bridge).
   */
  askClaude?: (commentId: string) => void;
  /** Every note on the current diff, whatever the group switches say (the chapter lists count them). */
  notes: readonly CodeAnnotation[];
}

const NoteActionsContext = createContext<NoteActions | null>(null);

export const NoteActionsProvider = NoteActionsContext.Provider;

export function useNoteActions(): NoteActions | null {
  return useContext(NoteActionsContext);
}
