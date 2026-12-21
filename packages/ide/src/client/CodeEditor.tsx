import { useCallback, useEffect, useRef, type ReactElement } from 'react'
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { bracketMatching, foldGutter, foldKeymap, HighlightStyle, indentOnInput, indentUnit, syntaxHighlighting } from '@codemirror/language'
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search'
import { Compartment, EditorState, Prec, StateEffect, StateField } from '@codemirror/state'
import {
  Decoration, type DecorationSet, drawSelection, dropCursor, EditorView, highlightActiveLine, highlightActiveLineGutter,
  highlightSpecialChars, keymap, lineNumbers, rectangularSelection,
} from '@codemirror/view'
import { tags } from '@lezer/highlight'
import { languageForPath } from './language.ts'
import { editorEnhancements } from './editor-enhancements.ts'
import { subscribeIdeEditorContributions } from './editor-extension-api.ts'
import { editorPluginExtensions } from './editor-plugin-host.ts'

const ideHighlightStyle = HighlightStyle.define([
  {
    tag: [
      tags.keyword, tags.modifier, tags.operatorKeyword, tags.controlKeyword,
      tags.definitionKeyword, tags.moduleKeyword,
    ],
    color: 'var(--ide-syntax-keyword)',
  },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: 'var(--ide-syntax-comment)', fontStyle: 'italic' },
  { tag: tags.docComment, color: 'var(--ide-syntax-doc)', fontStyle: 'italic' },
  {
    tag: [tags.string, tags.docString, tags.character, tags.attributeValue, tags.special(tags.string)],
    color: 'var(--ide-syntax-string)',
  },
  { tag: tags.regexp, color: 'var(--ide-syntax-string)' },
  { tag: tags.escape, color: 'var(--ide-syntax-escape)' },
  {
    tag: [tags.number, tags.integer, tags.float, tags.bool, tags.null, tags.atom, tags.constant(tags.variableName)],
    color: 'var(--ide-syntax-number)',
  },
  { tag: [tags.function(tags.variableName), tags.labelName], color: 'var(--ide-syntax-function)' },
  { tag: [tags.typeName, tags.className, tags.namespace], color: 'var(--ide-syntax-type)' },
  { tag: tags.propertyName, color: 'var(--ide-syntax-property)' },
  { tag: tags.attributeName, color: 'var(--ide-syntax-property)' },
  { tag: tags.tagName, color: 'var(--ide-syntax-tag)' },
  {
    tag: [
      tags.operator, tags.derefOperator, tags.arithmeticOperator, tags.logicOperator,
      tags.bitwiseOperator, tags.compareOperator, tags.updateOperator, tags.definitionOperator,
      tags.typeOperator, tags.controlOperator,
    ],
    color: 'var(--ide-syntax-operator)',
  },
  {
    tag: [tags.punctuation, tags.separator, tags.bracket, tags.angleBracket, tags.squareBracket, tags.paren, tags.brace],
    color: 'var(--ide-syntax-punctuation)',
  },
  { tag: [tags.meta, tags.documentMeta, tags.annotation, tags.processingInstruction], color: 'var(--ide-syntax-meta)' },
  {
    tag: [tags.heading, tags.heading1, tags.heading2, tags.heading3, tags.heading4, tags.heading5, tags.heading6],
    color: 'var(--ide-syntax-keyword)',
    fontWeight: '600',
  },
  { tag: [tags.link, tags.url], color: 'var(--ide-syntax-string)', textDecoration: 'underline' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strong, fontWeight: '700' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: tags.quote, color: 'var(--ide-syntax-comment)', fontStyle: 'italic' },
  { tag: tags.monospace, fontFamily: 'var(--dsw-font-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace)' },
  { tag: tags.inserted, color: 'var(--ide-syntax-inserted)' },
  { tag: tags.deleted, color: 'var(--ide-syntax-deleted)' },
  { tag: tags.changed, color: 'var(--ide-syntax-number)' },
  { tag: tags.invalid, color: 'var(--ide-syntax-invalid)', textDecoration: 'underline wavy' },
])

const ideEditorTheme = EditorView.theme({
  '&': {
    height: '100%',
    color: 'var(--dsw-alias-label-primary)',
    backgroundColor: 'transparent',
    fontSize: '12.5px',
  },
  '.cm-scroller': {
    fontFamily: 'var(--dsw-font-mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace)',
    lineHeight: '1.65',
    overflow: 'auto',
  },
  '.cm-content': { padding: '8px 0', caretColor: 'var(--dsw-alias-label-primary)' },
  '.cm-gutters': {
    backgroundColor: 'transparent',
    color: 'var(--dsw-alias-label-tertiary)',
    border: '0',
  },
  '.cm-lineNumbers .cm-gutterElement': { minWidth: '32px', padding: '0 10px 0 12px' },
  '.cm-activeLine': { backgroundColor: 'color-mix(in srgb, var(--dsw-alias-interactive-bg-hover) 55%, transparent)' },
  '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--dsw-alias-label-secondary)' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': {
    backgroundColor: 'color-mix(in srgb, var(--dsw-alias-state-business-primary) 28%, transparent)',
  },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--dsw-alias-label-primary)' },
  '.cm-searchMatch': { backgroundColor: 'color-mix(in srgb, var(--dsw-alias-state-warning-primary) 32%, transparent)' },
  '.cm-searchMatch.cm-searchMatch-selected': {
    backgroundColor: 'color-mix(in srgb, var(--dsw-alias-state-warning-primary) 55%, transparent)',
  },
  '.cm-panels': {
    backgroundColor: 'var(--dsw-alias-bg-layer-2)',
    color: 'var(--dsw-alias-label-primary)',
    borderColor: 'var(--dsw-alias-border-l2)',
  },
  '.cm-tooltip': {
    backgroundColor: 'var(--dsw-alias-bg-overlay)',
    color: 'var(--dsw-alias-label-primary)',
    borderColor: 'var(--dsw-alias-border-l2)',
  },
  '&.cm-focused': { outline: 'none' },
})

const setChangedLines = StateEffect.define<readonly number[]>()

const changedLinesField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, transaction) {
    let next = value.map(transaction.changes)
    for (const effect of transaction.effects) {
      if (!effect.is(setChangedLines)) continue
      const ranges = [...new Set(effect.value)]
        .filter(line => line >= 1 && line <= transaction.state.doc.lines)
        .sort((left, right) => left - right)
        .map(line => Decoration.line({ class: 'gps-ide-externalChange' }).range(transaction.state.doc.line(line).from))
      next = Decoration.set(ranges, true)
    }
    return next
  },
  provide: field => EditorView.decorations.from(field),
})

const EMPTY_LINES: readonly number[] = []
const idePluginCompartment = new Compartment()

function minimalTextChange(previous: string, next: string): { readonly from: number; readonly to: number; readonly insert: string } {
  let start = 0
  const limit = Math.min(previous.length, next.length)
  while (start < limit && previous.charCodeAt(start) === next.charCodeAt(start)) start += 1
  let endPrevious = previous.length
  let endNext = next.length
  while (endPrevious > start && endNext > start
    && previous.charCodeAt(endPrevious - 1) === next.charCodeAt(endNext - 1)) {
    endPrevious -= 1
    endNext -= 1
  }
  return { from: start, to: endPrevious, insert: next.slice(start, endNext) }
}

export interface CodeEditorProps {
  readonly path: string | null
  readonly value: string
  readonly openPaths?: readonly string[]
  readonly changedLines?: readonly number[]
  readonly reveal?: { readonly path: string; readonly line: number; readonly column: number; readonly token: number } | null
  readonly onChange: (value: string) => void
  readonly onSave: () => void
  readonly onCursor?: (cursor: { readonly line: number; readonly column: number }) => void
}

export function CodeEditor({
  path, value, openPaths, changedLines = EMPTY_LINES, reveal = null, onChange, onSave, onCursor,
}: CodeEditorProps): ReactElement {
  const host = useRef<HTMLDivElement | null>(null)
  const view = useRef<EditorView | null>(null)
  const states = useRef(new Map<string, EditorState>())
  const activePath = useRef<string | null>(null)
  const skipChange = useRef(false)
  const emitted = useRef<string | null>(null)
  const change = useRef(onChange)
  const save = useRef(onSave)
  const cursor = useRef(onCursor)

  useEffect(() => { change.current = onChange }, [onChange])
  useEffect(() => { save.current = onSave }, [onSave])
  useEffect(() => { cursor.current = onCursor }, [onCursor])

  const buildState = useCallback((statePath: string | null, doc: string): EditorState => EditorState.create({
    doc,
    extensions: [
      lineNumbers(),
      highlightActiveLineGutter(),
      highlightSpecialChars(),
      history(),
      foldGutter(),
      drawSelection(),
      dropCursor(),
      EditorState.allowMultipleSelections.of(true),
      indentOnInput(),
      indentUnit.of('  '),
      EditorState.tabSize.of(2),
      syntaxHighlighting(ideHighlightStyle),
      bracketMatching(),
      closeBrackets(),
      autocompletion(),
      rectangularSelection(),
      highlightActiveLine(),
      highlightSelectionMatches(),
      keymap.of([
        ...closeBracketsKeymap,
        ...defaultKeymap,
        ...searchKeymap,
        ...historyKeymap,
        ...foldKeymap,
        ...completionKeymap,
        indentWithTab,
      ]),
      Prec.highest(keymap.of([{
        key: 'Mod-s',
        run: () => {
          save.current()
          return true
        },
      }])),
      EditorView.updateListener.of(update => {
        if (update.docChanged && !skipChange.current) {
          const next = update.state.doc.toString()
          emitted.current = next
          change.current(next)
        }
        if (update.docChanged || update.selectionSet) {
          const head = update.state.selection.main.head
          const line = update.state.doc.lineAt(head)
          cursor.current?.({ line: line.number, column: head - line.from + 1 })
        }
      }),
      EditorView.contentAttributes.of({
        spellcheck: 'false',
        autocapitalize: 'off',
        'aria-label': statePath ?? 'Editor',
      }),
      EditorView.editable.of(statePath !== null),
      changedLinesField,
      statePath === null ? [] : languageForPath(statePath),
      editorEnhancements(statePath),
      idePluginCompartment.of(editorPluginExtensions(statePath)),
      ideEditorTheme,
    ],
  }), [])

  const reportCursor = useCallback((editor: EditorView): void => {
    const head = editor.state.selection.main.head
    const line = editor.state.doc.lineAt(head)
    cursor.current?.({ line: line.number, column: head - line.from + 1 })
  }, [])

  useEffect(() => {
    const parent = host.current
    if (parent === null) return
    const initial = buildState(path, value)
    const editor = new EditorView({ parent, state: initial })
    view.current = editor
    activePath.current = path
    if (path !== null) states.current.set(path, initial)
    emitted.current = value
    reportCursor(editor)
    return () => {
      view.current = null
      activePath.current = null
      states.current.clear()
      editor.destroy()
    }
  }, [buildState, reportCursor])

  useEffect(() => {
    const editor = view.current
    if (editor === null || path === null) return
    editor.dispatch({ effects: idePluginCompartment.reconfigure(editorPluginExtensions(path)) })
  }, [path])

  useEffect(() => subscribeIdeEditorContributions(() => {
    const editor = view.current
    const current = activePath.current
    if (editor === null || current === null) return
    editor.dispatch({ effects: idePluginCompartment.reconfigure(editorPluginExtensions(current)) })
  }), [])

  useEffect(() => {
    const editor = view.current
    if (editor === null) return
    const previousPath = activePath.current
    if (previousPath === path) {
      if (path === null) return
      if (emitted.current === value) return
      if (editor.state.doc.toString() !== value) {
        skipChange.current = true
        try {
          editor.dispatch({ changes: minimalTextChange(editor.state.doc.toString(), value) })
        } finally {
          skipChange.current = false
        }
        emitted.current = value
      }
      return
    }
    if (previousPath !== null) states.current.set(previousPath, editor.state)
    let next = path === null ? undefined : states.current.get(path)
    if (next === undefined || (path !== null && next.doc.toString() !== value)) {
      next = buildState(path, value)
      if (path !== null) states.current.set(path, next)
    }
    editor.setState(next)
    activePath.current = path
    emitted.current = value
    if (path !== null) reportCursor(editor)
  }, [buildState, path, reportCursor, value])

  useEffect(() => {
    const editor = view.current
    if (editor === null || reveal === null || reveal.path !== path) return
    const lineCount = editor.state.doc.lines
    const line = editor.state.doc.line(Math.max(1, Math.min(lineCount, reveal.line)))
    const head = line.from + Math.max(0, Math.min(line.length, reveal.column - 1))
    editor.dispatch({ selection: { anchor: head }, scrollIntoView: true })
    editor.focus()
    reportCursor(editor)
  }, [path, reportCursor, reveal])

  useEffect(() => {
    const editor = view.current
    if (editor === null) return
    editor.dispatch({ effects: setChangedLines.of(changedLines) })
  }, [changedLines, path])

  useEffect(() => {
    if (openPaths === undefined) return
    const keep = new Set(openPaths)
    for (const cached of [...states.current.keys()]) {
      if (!keep.has(cached) && cached !== path) states.current.delete(cached)
    }
  }, [openPaths, path])

  return <div ref={host} className="gps-ide-editorHost" />
}
