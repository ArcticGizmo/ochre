import { useEffect, useRef } from 'react';
import { EditorSelection, EditorState, type Range } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, WidgetType, keymap, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { HighlightStyle, syntaxHighlighting, syntaxTree } from '@codemirror/language';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { tags } from '@lezer/highlight';

/**
 * A section's markdown, edited in place with its syntax hidden except on the lines being edited (ADR 0016). The editor
 * never rewrites the text itself, so nothing an agent or a text editor wrote is lost; a caller that shifts heading
 * levels does it on the way in and out. Loaded on first use, like Monaco, so CodeMirror stays off the window-open path.
 */

class CheckWidget extends WidgetType {
  constructor(readonly done: boolean) {
    super();
  }
  eq(other: CheckWidget) {
    return other.done === this.done;
  }
  toDOM() {
    const box = document.createElement('span');
    box.className = this.done ? 'cm-md-check done' : 'cm-md-check';
    box.textContent = this.done ? '☑' : '☐';
    return box;
  }
}

class BulletWidget extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const dot = document.createElement('span');
    dot.className = 'cm-md-bullet';
    dot.textContent = '•';
    return dot;
  }
}

/** Every line a cursor or selection touches; those show their markdown as typed. */
function activeLines(state: EditorState): Set<number> {
  const lines = new Set<number>();
  for (const r of state.selection.ranges) {
    const last = state.doc.lineAt(r.to).number;
    for (let n = state.doc.lineAt(r.from).number; n <= last; n++) lines.add(n);
  }
  return lines;
}

function decorate(view: EditorView): DecorationSet {
  const { state } = view;
  const active = activeLines(state);
  const out: Range<Decoration>[] = [];
  const isActive = (from: number, to: number) => {
    const last = state.doc.lineAt(to).number;
    for (let n = state.doc.lineAt(from).number; n <= last; n++) if (active.has(n)) return true;
    return false;
  };
  const hide = (from: number, to: number) => {
    if (to > from) out.push(Decoration.replace({}).range(from, to));
  };
  // The space after a mark goes with it, so "### Risks" reads as "Risks".
  const withSpace = (to: number) => (state.doc.sliceString(to, to + 1) === ' ' ? to + 1 : to);

  for (const { from, to } of view.visibleRanges) {
    syntaxTree(state).iterate({
      from,
      to,
      enter: (node) => {
        const name = node.name;
        const level = /^ATXHeading(\d)$/.exec(name);
        if (level) {
          out.push(Decoration.line({ class: `cm-md-h${level[1]}` }).range(state.doc.lineAt(node.from).from));
          return;
        }
        if (isActive(node.from, node.to)) return;
        const parent = node.node.parent?.name;
        if (name === 'HeaderMark') hide(node.from, withSpace(node.to));
        else if (name === 'EmphasisMark' || name === 'StrikethroughMark' || name === 'LinkMark') hide(node.from, node.to);
        else if (name === 'CodeMark' && parent === 'InlineCode') hide(node.from, node.to);
        else if (name === 'URL' && parent === 'Link') hide(node.from, node.to);
        else if (name === 'TaskMarker') {
          const done = /x/i.test(state.doc.sliceString(node.from, node.to));
          out.push(Decoration.replace({ widget: new CheckWidget(done) }).range(node.from, node.to));
        } else if (name === 'ListMark' && node.node.parent?.parent?.name === 'BulletList') {
          // A task item shows only its box, as the page does; a plain item gets a bullet.
          if (node.node.parent?.getChild('Task')) hide(node.from, withSpace(node.to));
          else out.push(Decoration.replace({ widget: new BulletWidget() }).range(node.from, node.to));
        }
      },
    });
  }
  return Decoration.set(out, true);
}

const livePreview = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = decorate(view);
    }
    update(u: ViewUpdate) {
      if (u.docChanged || u.selectionSet || u.viewportChanged || syntaxTree(u.startState) !== syntaxTree(u.state)) this.decorations = decorate(u.view);
    }
  },
  { decorations: (v) => v.decorations },
);

const highlight = HighlightStyle.define([
  { tag: tags.heading, fontWeight: '600' },
  { tag: tags.strong, fontWeight: '700' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: tags.monospace, fontFamily: "'Cascadia Mono', Consolas, ui-monospace, monospace", fontSize: '13px' },
  { tag: [tags.link, tags.url], color: 'var(--accent)' },
  { tag: [tags.processingInstruction, tags.contentSeparator, tags.labelName], color: 'var(--muted)' },
  { tag: tags.quote, color: 'var(--muted)' },
]);

// Ochre's own colours, through its CSS variables, so the light and dark themes both follow.
const theme = EditorView.theme({
  '&': { color: 'var(--text)', backgroundColor: 'var(--bg)', fontSize: '14px' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'inherit', lineHeight: '1.6', maxHeight: '60vh', overflow: 'auto' },
  '.cm-content': { padding: '10px 12px', caretColor: 'var(--accent)', minHeight: '8em' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--accent)' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
    backgroundColor: 'color-mix(in srgb, var(--accent) 28%, transparent)',
  },
  '.cm-md-h1, .cm-md-h2': { fontSize: '18px' },
  '.cm-md-h3': { fontSize: '16px' },
  '.cm-md-h4': { fontSize: '15px' },
  '.cm-md-bullet': { color: 'var(--muted)', paddingRight: '0.4em' },
  '.cm-md-check': { color: 'var(--muted)', paddingRight: '0.3em' },
  '.cm-md-check.done': { color: 'var(--accent)' },
});

export type Format = 'heading' | 'subheading' | 'bold' | 'italic' | 'code' | 'link' | 'list' | 'check';

const wraps: Partial<Record<Format, [string, string]>> = { bold: ['**', '**'], italic: ['*', '*'], code: ['`', '`'], link: ['[', '](https://)'] };
const prefixes: Partial<Record<Format, string>> = { list: '- ', check: '- [ ] ' };

/** A section's headings start at ###; with its levels shifted down, the editor's start at # instead. */
const headingLevel = (format: Format, shift: number) => (format === 'heading' ? 3 : 4) - shift;
// Any heading or list prefix a line already has, so switching kinds replaces it rather than stacking.
const anyPrefix = /^(#{1,6} |[-*+] \[[ xX]\] |[-*+] )/;

export function applyFormat(view: EditorView, format: Format, shift = 0) {
  const { state } = view;
  const wrap = wraps[format];
  if (wrap) {
    const [left, right] = wrap;
    view.dispatch(
      state.changeByRange((r) => ({
        changes: [
          { from: r.from, insert: left },
          { from: r.to, insert: right },
        ],
        range: EditorSelection.range(r.from + left.length, r.to + left.length),
      })),
    );
  } else {
    const prefix = prefixes[format] ?? '#'.repeat(headingLevel(format, shift)) + ' ';
    const changes = [];
    const seen = new Set<number>();
    for (const r of state.selection.ranges) {
      for (let n = state.doc.lineAt(r.from).number; n <= state.doc.lineAt(r.to).number; n++) {
        if (seen.has(n)) continue;
        seen.add(n);
        const line = state.doc.line(n);
        const had = anyPrefix.exec(line.text)?.[0] ?? '';
        // Pressing the same button again takes the prefix off.
        changes.push({ from: line.from, to: line.from + had.length, insert: had === prefix ? '' : prefix });
      }
    }
    view.dispatch({ changes });
  }
  view.focus();
}

interface Props {
  initial: string;
  label: string;
  onChange: (text: string) => void;
  onSave: () => void;
  onCancel: () => void;
  /** The editor, for changes made from outside it (demoting a heading). */
  onView?: (view: EditorView | null) => void;
  /** How many levels the caller shifted the text's headings down, so the heading buttons write the right number of #. */
  headingShift?: number;
}

const buttons: { format: Format; label: string; title: string }[] = [
  { format: 'heading', label: 'H', title: 'Heading' },
  { format: 'subheading', label: 'H', title: 'Smaller heading' },
  { format: 'bold', label: 'B', title: 'Bold (Ctrl+B)' },
  { format: 'italic', label: 'I', title: 'Italic (Ctrl+I)' },
  { format: 'code', label: '</>', title: 'Code' },
  { format: 'link', label: 'Link', title: 'Link' },
  { format: 'list', label: '• List', title: 'Bulleted list' },
  { format: 'check', label: '☐ Checklist', title: 'Checklist' },
];

export default function LiveEditor({ initial, label, onChange, onSave, onCancel, onView, headingShift = 0 }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  // Read through a ref, so the editor is made once and still calls the latest handlers.
  const handlers = useRef({ onChange, onSave, onCancel });
  handlers.current = { onChange, onSave, onCancel };

  useEffect(() => {
    const v = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: initial,
        extensions: [
          history(),
          keymap.of([
            { key: 'Mod-s', preventDefault: true, run: () => (handlers.current.onSave(), true) },
            { key: 'Escape', run: () => (handlers.current.onCancel(), true) },
            { key: 'Mod-b', run: (ed) => (applyFormat(ed, 'bold'), true) },
            { key: 'Mod-i', run: (ed) => (applyFormat(ed, 'italic'), true) },
            ...defaultKeymap,
            ...historyKeymap,
          ]),
          markdown({ base: markdownLanguage }),
          syntaxHighlighting(highlight),
          livePreview,
          EditorView.lineWrapping,
          theme,
          EditorView.contentAttributes.of({ 'aria-label': label }),
          EditorView.updateListener.of((u) => u.docChanged && handlers.current.onChange(u.state.doc.toString())),
        ],
      }),
    });
    view.current = v;
    v.dispatch({ selection: { anchor: v.state.doc.length } });
    v.focus();
    onView?.(v);
    return () => {
      onView?.(null);
      view.current = null;
      v.destroy();
    };
    // Made once per edit; the text it starts from is fixed for that edit.
  }, []);

  return (
    <div className="live-editor">
      <div className="live-toolbar" role="toolbar" aria-label="Formatting">
        {buttons.map((b) => (
          <button
            key={b.format}
            type="button"
            title={b.title}
            aria-label={b.title}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => view.current && applyFormat(view.current, b.format, headingShift)}
          >
            {b.format === 'heading' || b.format === 'subheading' ? `H${headingLevel(b.format, headingShift)}` : b.label}
          </button>
        ))}
      </div>
      <div ref={host} />
    </div>
  );
}
