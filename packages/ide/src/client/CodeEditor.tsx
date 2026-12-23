import { useCallback, useEffect, useRef, useState, type ReactElement } from 'react'
import { createPortal } from 'react-dom'
import { autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap } from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import {
  bracketMatching, foldEffect, foldGutter, foldKeymap, indentOnInput, indentUnit, syntaxHighlighting,
  unfoldEffect,
} from '@codemirror/language'
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search'
import { Compartment, EditorState, Prec } from '@codemirror/state'
import {
  drawSelection, dropCursor, EditorView, highlightActiveLine, highlightActiveLineGutter,
  highlightSpecialChars, keymap, lineNumbers, rectangularSelection,
} from '@codemirror/view'
import { languageForPath } from './language.ts'
import {
  definitionCandidates, definitionHoverInfo, definitionHoverInfoFromLines, definitionPointerAt, findDefinitionInText,
  type DefinitionHoverInfo,
} from './definition.ts'
import { editorEnhancements } from './editor-enhancements.ts'
import { subscribeIdeEditorContributions } from './editor-extension-api.ts'
import { editorPluginExtensions } from './editor-plugin-host.ts'
import {
  changedLinesField, definitionHoverField, ideEditorTheme, ideHighlightStyle, minimalTextChange,
  setChangedLines, setDefinitionHover,
} from './editor-setup.ts'
import { buildFoldMarker } from './fold-marker.ts'

const EMPTY_LINES: readonly number[] = []
const idePluginCompartment = new Compartment()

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
      foldGutter({ markerDOM: open => buildFoldMarker(open, animateFoldMarkers.current) }),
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
  }), [hideDefinitionHover, presentDefinitionHover])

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
