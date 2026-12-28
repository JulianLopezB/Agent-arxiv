/**
 * A sentence that happens to contain "=" is not an equation. Two ordinary
 * words in a row, outside braces and LaTeX commands, mean the line is prose:
 * "Is W(k) = O(log k)? A lower-bound family…" must stay text.
 */
export function looksLikeProse(line: string): boolean {
  let bare = line;
  for (let depth = 0; depth < 6 && /\{[^{}]*\}/.test(bare); depth++) {
    bare = bare.replace(/\{[^{}]*\}/g, '');
  }
  bare = bare.replace(/\\[A-Za-z]+/g, ' ');
  return /(^|[^A-Za-z0-9_^\\])[A-Za-z]{2,}\s+[A-Za-z]{3,}(?![A-Za-z0-9_^({])/.test(bare);
}
