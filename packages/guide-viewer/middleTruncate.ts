const ELLIPSIS = '…';

/**
 * A directory path cut from the middle to fit `maxChars` characters: whole segments from the front and the back stay
 * (`shared/src/…/grant`), as many as fit, the back one never dropped before the front. A single segment too long on
 * its own keeps its head and tail around an ellipsis. Never touches a file name: the caller shows that whole.
 * `maxChars` of 0 or less gives ''.
 */
export function middleTruncateDirectory(directory: string, maxChars: number): string {
  if (directory.length <= maxChars) return directory;
  if (maxChars < 1) return '';
  const parts = directory.split('/').filter(Boolean);
  const prefix = directory.startsWith('/') ? '/' : '';
  if (parts.length > 1) {
    // Keep k segments, front-heavy (the root names the area, the last names the place); fewest dropped first.
    for (let keep = parts.length - 1; keep >= 2; keep--) {
      const tail = Math.max(1, Math.floor(keep / 2));
      const head = keep - tail;
      const candidate = `${prefix}${parts.slice(0, head).join('/')}/${ELLIPSIS}/${parts.slice(parts.length - tail).join('/')}`;
      if (candidate.length <= maxChars) return candidate;
    }
    const last = `${ELLIPSIS}/${parts[parts.length - 1]}`;
    if (last.length <= maxChars) return last;
  }
  const single = parts.length > 0 ? parts[parts.length - 1]! : directory;
  if (maxChars < 3) return ELLIPSIS;
  const tail = Math.floor((maxChars - 1) / 2);
  const head = maxChars - 1 - tail;
  return `${single.slice(0, head)}${ELLIPSIS}${single.slice(single.length - tail)}`;
}
