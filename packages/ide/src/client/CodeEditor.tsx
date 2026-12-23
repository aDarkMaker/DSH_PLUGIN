import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react'
import { createPortal } from 'react-dom'
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import {
  bracketMatching, foldEffect, foldGutter, foldKeymap, HighlightStyle, indentOnInput, indentUnit, syntaxHighlighting,
  unfoldEffect,
} from '@codemirror/language'
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search'
import { Compartment, EditorState, Prec, StateEffect, StateField } from '@codemirror/state'
import {
  Decoration, type DecorationSet, drawSelection, dropCursor, EditorView, highlightActiveLine, highlightActiveLineGutter,
  highlightSpecialChars, keymap, lineNumbers, rectangularSelection,
} from '@codemirror/view'
import { tags } from '@lezer/highlight'
import { languageForPath } from './language.ts'
import {
  definitionCandidates, definitionHoverInfo, definitionHoverInfoFromLines, definitionPointerAt, findDefinitionInText,
  type DefinitionHoverInfo,
} from './definition.ts'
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

const setDefinitionHover = StateEffect.define<{ readonly from: number; readonly to: number } | null>()

const definitionHoverField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, transaction) {
    let next = value.map(transaction.changes)
    for (const effect of transaction.effects) {
      if (!effect.is(setDefinitionHover)) continue
      if (effect.value === null) {
        next = Decoration.none
        continue
      }
      const { from, to } = effect.value
      next = from >= 0 && from < to && to <= transaction.state.doc.length
        ? Decoration.set([Decoration.mark({ class: 'gps-ide-definitionLink' }).range(from, to)])
        : Decoration.none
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
  readonly onDefinition?: (path: string, content: string, position: number) => void
  readonly onDefinitionHover?: (path: string, content: string, position: number) => Promise<DefinitionHoverInfo | null>
}

interface DefinitionCardView {
  readonly info: DefinitionHoverInfo
  readonly left: number
  readonly top: number
  readonly bottom: number
  readonly above: boolean
}

export function CodeEditor({
  path, value, openPaths, changedLines = EMPTY_LINES, reveal = null, onChange, onSave, onCursor, onDefinition, onDefinitionHover,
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
  const definition = useRef(onDefinition)
  const requestDefinitionHover = useRef(onDefinitionHover)
  const [definitionCard, setDefinitionCard] = useState<DefinitionCardView | null>(null)
  const hoverSequence = useRef(0)
  const hoverKey = useRef<string | null>(null)
  const hoverMarked = useRef(false)
  const definitionIndex = useRef(new Map<string, DefinitionHoverInfo | null>())
  const definitionIndexGeneration = useRef(0)
  const animateFoldMarkers = useRef(false)
  const foldMarkerAnimationTimer = useRef<number | null>(null)

  useEffect(() => { change.current = onChange }, [onChange])
  useEffect(() => { save.current = onSave }, [onSave])
  useEffect(() => { cursor.current = onCursor }, [onCursor])
  useEffect(() => { definition.current = onDefinition }, [onDefinition])
  useEffect(() => { requestDefinitionHover.current = onDefinitionHover }, [onDefinitionHover])

  const hideDefinitionHover = useCallback(() => {
    hoverSequence.current += 1
    hoverKey.current = null
    setDefinitionCard(previous => previous === null ? previous : null)
    if (!hoverMarked.current) return
    hoverMarked.current = false
    const editor = view.current
    if (editor !== null) editor.dispatch({ effects: setDefinitionHover.of(null) })
  }, [])

  const presentDefinitionHover = useCallback((editor: EditorView, from: number, to: number, info: DefinitionHoverInfo): void => {
    const start = editor.coordsAtPos(from)
    const end = editor.coordsAtPos(to)
    if (start === null || end === null) return
    editor.dispatch({ effects: setDefinitionHover.of({ from, to }) })
    hoverMarked.current = true
    const width = Math.min(380, window.innerWidth - 16)
    const left = Math.min(Math.max(8, Math.min(start.left, end.left)), Math.max(8, window.innerWidth - width - 8))
    const top = Math.min(start.top, end.top)
    const bottom = Math.max(start.bottom, end.bottom)
    setDefinitionCard({ info, left, top, bottom, above: bottom + 170 > window.innerHeight })
  }, [])

  const createFoldMarker = useCallback((open: boolean): HTMLElement => {
    const marker = document.createElement('span')
    marker.className = `gps-ide-foldMarker ${open ? 'is-open' : 'is-closed'}${animateFoldMarkers.current ? ' is-animating' : ''}`
    marker.title = open ? 'Fold line' : 'Unfold line'
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    icon.setAttribute('class', 'gps-ide-foldChevron')
    icon.setAttribute('viewBox', '0 0 12 12')
    icon.setAttribute('width', '12')
    icon.setAttribute('height', '12')
    icon.setAttribute('aria-hidden', 'true')
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
    path.setAttribute('d', 'M4.25 2.75 7.5 6l-3.25 3.25')
    path.setAttribute('fill', 'none')
    path.setAttribute('stroke', 'currentColor')
    path.setAttribute('stroke-width', '1.4')
    path.setAttribute('stroke-linecap', 'round')
    path.setAttribute('stroke-linejoin', 'round')
    icon.append(path)
    marker.append(icon)
    return marker
  }, [])

  useEffect(() => {
    const generation = ++definitionIndexGeneration.current
    const cache = definitionIndex.current
    cache.clear()
    if (path === null) return
    const content = value
    const lines = content.split('\n')
    const request = requestDefinitionHover.current
    for (const candidate of definitionCandidates(content, path)) {
      if (!candidate.imported && candidate.target !== null) {
        cache.set(candidate.name, definitionHoverInfoFromLines(lines, candidate.target))
        continue
      }
      if (request === undefined) continue
      void request(path, content, candidate.position).then(info => {
        if (generation === definitionIndexGeneration.current) cache.set(candidate.name, info)
      }, () => {
        if (generation === definitionIndexGeneration.current) cache.set(candidate.name, null)
      })
    }
  }, [path, value])

  const buildState = useCallback((statePath: string | null, doc: string): EditorState => EditorState.create({
    doc,
    extensions: [
      lineNumbers(),
      highlightActiveLineGutter(),
      highlightSpecialChars(),
      history(),
      foldGutter({ markerDOM: createFoldMarker }),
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
        if (update.docChanged) window.setTimeout(hideDefinitionHover, 0)
        if (update.docChanged || update.selectionSet) {
          const head = update.state.selection.main.head
          const line = update.state.doc.lineAt(head)
          cursor.current?.({ line: line.number, column: head - line.from + 1 })
        }
      }),
      EditorState.transactionExtender.of(transaction => {
        if (!transaction.effects.some(effect => effect.is(foldEffect) || effect.is(unfoldEffect))) return null
        animateFoldMarkers.current = true
        if (foldMarkerAnimationTimer.current !== null) window.clearTimeout(foldMarkerAnimationTimer.current)
        foldMarkerAnimationTimer.current = window.setTimeout(() => {
          foldMarkerAnimationTimer.current = null
          animateFoldMarkers.current = false
        }, 0)
        return null
      }),
      statePath === null ? [] : EditorView.domEventHandlers({
        mousedown(event, view) {
          if (event.button !== 0 || event.altKey || !(event.metaKey || event.ctrlKey)) return false
          const position = view.posAtCoords({ x: event.clientX, y: event.clientY })
          if (position === null || definitionPointerAt(view.state.doc.toString(), position) === null) return false
          event.preventDefault()
          definition.current?.(statePath, view.state.doc.toString(), position)
          return true
        },
        mousemove(event, view) {
          const position = view.posAtCoords({ x: event.clientX, y: event.clientY })
          if (position === null) {
            hideDefinitionHover()
            return false
          }
          const line = view.state.doc.lineAt(position)
          const pointer = definitionPointerAt(line.text, position - line.from)
          if (pointer === null) {
            hideDefinitionHover()
            return false
          }
          const from = line.from + pointer.from
          const to = line.from + pointer.to
          const key = `${from}:${to}`
          if (hoverKey.current === key) return false
          hideDefinitionHover()
          hoverKey.current = key
          const sequence = ++hoverSequence.current
          const indexKey = pointer.kind === 'identifier' && pointer.qualifier === null ? pointer.name : null
          if (indexKey !== null && definitionIndex.current.has(indexKey)) {
            const info = definitionIndex.current.get(indexKey)
            if (info !== null && info !== undefined) presentDefinitionHover(view, from, to, info)
            return false
          }
          if (indexKey !== null) {
            const content = view.state.doc.toString()
            const local = findDefinitionInText(content, indexKey, statePath)
            if (local !== null) {
              const info = definitionHoverInfo(content, local)
              definitionIndex.current.set(indexKey, info)
              presentDefinitionHover(view, from, to, info)
              return false
            }
          }
          const request = requestDefinitionHover.current
          if (request === undefined) return false
          const generation = definitionIndexGeneration.current
          void request(statePath, view.state.doc.toString(), position).then(info => {
            if (info === null) {
              if (generation === definitionIndexGeneration.current && indexKey !== null) definitionIndex.current.set(indexKey, null)
              return
            }
            if (generation === definitionIndexGeneration.current && indexKey !== null) definitionIndex.current.set(indexKey, info)
            if (sequence !== hoverSequence.current) return
            presentDefinitionHover(view, from, to, info)
          }, () => {})
          return false
        },
        mouseleave() {
          hideDefinitionHover()
          return false
        },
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
      definitionHoverField,
      ideEditorTheme,
    ],
  }), [createFoldMarker, hideDefinitionHover, presentDefinitionHover])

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
    const hideOnScroll = (): void => { hideDefinitionHover() }
    editor.scrollDOM.addEventListener('scroll', hideOnScroll, { passive: true })
    window.addEventListener('blur', hideOnScroll)
    return () => {
      editor.scrollDOM.removeEventListener('scroll', hideOnScroll)
      window.removeEventListener('blur', hideOnScroll)
      view.current = null
      activePath.current = null
      states.current.clear()
      editor.destroy()
    }
  }, [buildState, hideDefinitionHover, reportCursor])

  useEffect(() => () => {
    hoverSequence.current += 1
    definitionIndexGeneration.current += 1
    definitionIndex.current.clear()
    animateFoldMarkers.current = false
    if (foldMarkerAnimationTimer.current !== null) {
      window.clearTimeout(foldMarkerAnimationTimer.current)
      foldMarkerAnimationTimer.current = null
    }
  }, [])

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
    hideDefinitionHover()
    animateFoldMarkers.current = false
    if (foldMarkerAnimationTimer.current !== null) {
      window.clearTimeout(foldMarkerAnimationTimer.current)
      foldMarkerAnimationTimer.current = null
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
  }, [buildState, hideDefinitionHover, path, reportCursor, value])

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

  return (
    <>
      <div ref={host} className="gps-ide-editorHost" />
      {definitionCard !== null ? createPortal(
        <div
          className={`gps-ide-definitionCard${definitionCard.above ? ' is-above' : ''}`}
          role="tooltip"
          style={{
            left: definitionCard.left,
            top: definitionCard.above ? definitionCard.top : definitionCard.bottom + 8,
          }}
        >
          <div className="gps-ide-definitionCardSignature">{definitionCard.info.signature}</div>
          {definitionCard.info.documentation !== null ? (
            <div className="gps-ide-definitionCardDoc">{definitionCard.info.documentation}</div>
          ) : null}
          <div className="gps-ide-definitionCardPath">
            {`${definitionCard.info.target.path}:${definitionCard.info.target.line}`}
          </div>
        </div>,
        document.body,
      ) : null}
    </>
  )
}
