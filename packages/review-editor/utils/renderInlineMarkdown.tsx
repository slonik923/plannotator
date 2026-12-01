import type React from 'react';
import { renderInlineMarkdown as renderGuideInlineMarkdown } from '@plannotator/guide-viewer/renderInlineMarkdown';
import { emojifyMarkdown } from './emojiShortcodes';

/** The guide viewer's inline Markdown, with GitHub emoji shortcodes drawn as emoji (outside code), as GitHub shows them. */
export function renderInlineMarkdown(...args: Parameters<typeof renderGuideInlineMarkdown>): React.ReactNode[] {
  const [text, opts] = args;
  return renderGuideInlineMarkdown(emojifyMarkdown(text), opts);
}
