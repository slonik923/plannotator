import { describe, expect, test } from 'bun:test';
import { emojifyMarkdown, emojiFor } from './emojiShortcodes';

describe('GitHub emoji shortcodes', () => {
  test('known codes become emoji; unknown ones stay as written', () => {
    expect(emojifyMarkdown(':warning: **MSW UI preview** :eyes: Codex review :+1:')).toBe('⚠️ **MSW UI preview** 👀 Codex review 👍');
    expect(emojifyMarkdown('a :not_a_known_code: here, and a time 10:30:00')).toBe('a :not_a_known_code: here, and a time 10:30:00');
    expect(emojiFor('white_check_mark')).toBe('✅');
  });

  test('code stays code: inline spans and fenced blocks are left alone', () => {
    expect(emojifyMarkdown('use `:warning:` literally, but :warning: here')).toBe('use `:warning:` literally, but ⚠️ here');
    expect(emojifyMarkdown('```yaml\nkey: :warning:\n```\nafter :tada:')).toBe('```yaml\nkey: :warning:\n```\nafter 🎉');
  });
});
