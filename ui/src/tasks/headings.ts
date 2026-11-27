const fence = /^ {0,3}(?:```|~~~)/;
const heading = /^#{1,6}(?=[ \t]|$)/;

/**
 * Moves every markdown heading `by` levels, clamped to 1..6, leaving code blocks alone (a `# comment` in a shell
 * snippet isn't a heading). Lets the description's editor show its `##` headings as `#`, since in the file a
 * single `#` starts a section (ADR 0020).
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
