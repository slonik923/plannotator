import { describe, expect, test } from 'bun:test';
import { middleTruncateDirectory } from './middleTruncate';

describe('middleTruncateDirectory', () => {
  test('a directory that fits is left alone', () => {
    expect(middleTruncateDirectory('shared/src/grant', 40)).toBe('shared/src/grant');
  });

  test('cuts whole segments from the middle, keeping the front and the last', () => {
    expect(middleTruncateDirectory('shared/src/modules/grant', 20)).toBe('shared/src/…/grant');
    expect(middleTruncateDirectory('shared/src/modules/grant', 40)).toBe('shared/src/modules/grant');
    expect(middleTruncateDirectory('a/b/c/d/e/f', 9)).toBe('a/b/…/e/f');
  });

  test('keeps fewer segments as room shrinks, down to …/last', () => {
    expect(middleTruncateDirectory('shared/src/modules/grant', 17)).toBe('shared/…/grant');
    expect(middleTruncateDirectory('shared/src/modules/grant', 8)).toBe('…/grant');
  });

  test('one segment too long on its own keeps its head and tail around an ellipsis', () => {
    const cut = middleTruncateDirectory('averyveryverylongdirectoryname', 11);
    expect(cut).toHaveLength(11);
    expect(cut).toContain('…');
    expect(cut.startsWith('avery')).toBe(true);
    expect(cut.endsWith('yname')).toBe(true);
  });

  test('no room gives nothing, a sliver of room gives the ellipsis', () => {
    expect(middleTruncateDirectory('shared/src/grant', 0)).toBe('');
    expect(middleTruncateDirectory('shared/src/grant', 2)).toBe('…');
  });

  test('a leading slash survives', () => {
    expect(middleTruncateDirectory('/usr/local/lib/node', 14)).toBe('/usr/…/node');
  });
});
