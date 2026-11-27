import DOMPurify from 'dompurify';
import { marked } from 'marked';

// Task notes are written by people and by agents, and agents relay text from tickets and web pages, so the HTML
// is sanitised before it reaches the DOM (docs/security.md, threats 2 and 5). Links stay links: clicking one is a
// navigation the host refuses and hands to the real browser.
//
// A task-list box is drawn as a glyph rather than an <input>, which the sanitiser rightly strips: without this a
// ticked item would read the same as an open one. Each box carries its place in the text, which is how a checklist
// section names the item to tick (TaskDocument.SetChecklistItem counts the same way).
let boxIndex = 0;
marked.use({
  renderer: {
    checkbox({ checked }) {
      const i = boxIndex++;
      return checked
        ? `<span class="md-check done" data-index="${i}" role="img" aria-label="done">☑</span> `
        : `<span class="md-check" data-index="${i}" role="img" aria-label="not done">☐</span> `;
    },
  },
});

export function renderMarkdown(text: string): string {
  boxIndex = 0;
  const html = marked.parse(text, { async: false, gfm: true, breaks: false });
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'iframe', 'img'],
    FORBID_ATTR: ['style'],
  });
}
