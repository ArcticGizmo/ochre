const fence = /^ {0,3}(?:```|~~~)/;
const heading = /^#{1,6}(?=[ \t]|$)/;

/**
 * Moves every markdown heading `by` levels, clamped to 1..6, leaving code blocks alone (a `# comment` in a shell
 * snippet isn't a heading). Lets an editor show a section's `###` headings as `#`, since inside a section the
 * file's own `#` and `##` are taken by section headings (ADR 0016).
 */
export function shiftHeadings(text: string, by: number): string {
  if (by === 0) return text;
  let fenced = false;
  return text
    .split('\n')
    .map((line) => {
      if (fence.test(line)) {
        fenced = !fenced;
        return line;
      }
      const marks = fenced ? null : heading.exec(line)?.[0];
      if (!marks) return line;
      return '#'.repeat(Math.min(6, Math.max(1, marks.length + by))) + line.slice(marks.length);
    })
    .join('\n');
}
