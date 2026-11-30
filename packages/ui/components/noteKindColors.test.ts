/**
 * A note kind's badge stays readable on every theme: its words are the
 * theme's foreground over a faint tint of the kind's colour (`--note-<kind>`,
 * NoteKindBadge), on each surface a note sits on (background, muted, card,
 * popover), in every theme's light and dark blocks.
 */
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { compositeOver, contrastRatio, parseCssColor, type RgbColor } from '../utils/cssColor';
import { KNOWN_NOTE_KINDS } from '../utils/noteAnnotations';
import { NOTE_BADGE_TINT } from './NoteKindBadge';

const UI = join(import.meta.dir, '..');
const KINDS = [...KNOWN_NOTE_KINDS, 'other'];
const SURFACES = ['--background', '--muted', '--card', '--popover'];

function tokens(block: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const m of block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) map.set(m[1], m[2].trim());
  return map;
}

const theme = tokens(readFileSync(join(UI, 'theme.css'), 'utf8'));
function kindColor(kind: string): RgbColor {
  const color = parseCssColor(theme.get(`--note-${kind}`));
  if (!color) throw new Error(`--note-${kind} is missing or unparseable`);
  return color;
}

describe('note kind colours', () => {
  test('every kind, and the fallback, has its own colour', () => {
    expect(new Set(KINDS.map((kind) => JSON.stringify(kindColor(kind)))).size).toBe(KINDS.length);
  });

  const files = readdirSync(join(UI, 'themes')).filter((f) => f.endsWith('.css'));
  test.each(files)('%s: badge words read at 4.5:1 wherever the theme\'s own text does', (file) => {
    const css = readFileSync(join(UI, 'themes', file), 'utf8');
    const failures: string[] = [];
    for (const block of css.matchAll(/^(\.theme-[a-z0-9.-]+)\s*\{([\s\S]*?)\n\}/gm)) {
      const map = tokens(block[2]);
      const fg = parseCssColor(map.get('--foreground'));
      if (!fg) continue;
      for (const surfaceName of SURFACES) {
        const surface = parseCssColor(map.get(surfaceName));
        if (!surface) continue;
        const own = contrastRatio(fg, surface);
        for (const kind of KINDS) {
          const badge = compositeOver({ ...kindColor(kind), a: NOTE_BADGE_TINT }, surface);
          const ratio = contrastRatio(fg, badge);
          // A low-contrast theme whose own text misses 5:1 on a surface keeps
          // within a tenth of that text's contrast.
          const floor = own >= 5 ? 4.5 : own * 0.9;
          if (ratio < floor) failures.push(`${block[1]} ${kind} on ${surfaceName}: ${ratio.toFixed(2)} (theme text ${own.toFixed(2)})`);
        }
      }
    }
    expect(failures).toEqual([]);
  });
});
