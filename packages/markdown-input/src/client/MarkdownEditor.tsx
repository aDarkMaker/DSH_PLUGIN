import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { LexicalComposer } from '@lexical/react/LexicalComposer'
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary'
import { ContentEditable } from '@lexical/react/LexicalContentEditable'
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext'
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin'
import { ListPlugin } from '@lexical/react/LexicalListPlugin'
import { MarkdownShortcutPlugin } from '@lexical/react/LexicalMarkdownShortcutPlugin'
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin'
import { TabIndentationPlugin } from '@lexical/react/LexicalTabIndentationPlugin'
import {
  $getRoot,
  $getSelection,
  $insertNodes,
  $isElementNode,
  $isRangeSelection,
  $isTextNode,
  COMMAND_PRIORITY_CRITICAL,
  COMMAND_PRIORITY_HIGH,
  $addUpdateTag,
  KEY_ARROW_DOWN_COMMAND,
  KEY_ARROW_UP_COMMAND,
  KEY_ENTER_COMMAND,
  KEY_ESCAPE_COMMAND,
  KEY_SPACE_COMMAND,
  KEY_TAB_COMMAND,
  PASTE_COMMAND,
  type LexicalEditor,
  type LexicalNode,
} from 'lexical'
import { $generateNodesFromMarkdownString, $convertFromMarkdownString, $convertToMarkdownString } from '@lexical/markdown'
import { MARKDOWN_NODES, MARKDOWN_THEME, MARKDOWN_TRANSFORMERS, looksLikeMarkdown } from './markdown.ts'
import { $applyLineStartBlockShortcut, $hasLineStartBlockShortcut } from './block-shortcuts.ts'
import { readCaretMarkdownOffset } from './trigger-caret.ts'

type LocaleKey = 'editorLabel'
type ArbitrateKey = 'up' | 'down' | 'enter' | 'escape' | 'tab' | 'tabBack'
type ArbitrateOutcome = 'consumed' | 'pick-highlighted' | 'pass'

export interface MarkdownEditorCommands {
  readonly canSubmit: () => boolean
  readonly submit: (accelerated: boolean) => void
  readonly arbitrate: (key: ArbitrateKey, composing: boolean) => ArbitrateOutcome
  readonly space: () => boolean
  readonly recallHistory: (direction: 'older' | 'newer') => boolean
  readonly dismissPopup: () => void
  readonly intakeFiles?: (files: readonly File[], directories?: ReadonlySet<File>) => void
}

export interface MarkdownEditorProps {
  readonly markdown: string
  readonly editable: boolean
  readonly ariaLabel: string
  readonly placeholder: ReactNode
  readonly t: (key: LocaleKey) => string
  readonly commands: MarkdownEditorCommands
  readonly onMarkdownChange: (markdown: string) => void
  readonly onCaretChange?: (offset: number | null) => void
}

const EXTERNAL_TAG = 'fm-external'
const BLOCK_SHORTCUT_TAG = 'fm-block-shortcut'

function topLevelOf(node: LexicalNode): LexicalNode {
  const root = $getRoot()
  let current = node
  while (current.getParent() !== null && current.getParent() !== root) current = current.getParent()!
  return current
}

function isComposing(event: KeyboardEvent | null): boolean {
  return event !== null && (event.isComposing || event.keyCode === 229)
}

function caretAtDraftEnd(): boolean {
  const selection = $getSelection()
  if (!$isRangeSelection(selection) || !selection.isCollapsed()) return false
  const last = $getRoot().getLastDescendant()
  if (last === null) return true
  const node = selection.anchor.getNode()
  if (node.getKey() !== last.getKey()) return false
  if ($isTextNode(node)) return selection.anchor.offset >= node.getTextContentSize()
  if ($isElementNode(node)) return selection.anchor.offset >= node.getChildrenSize()
  return false
}

function EditorSurface({
  markdown, editable, ariaLabel, placeholder, t, commands, onMarkdownChange, onCaretChange,
}: MarkdownEditorProps) {
  const [editor] = useLexicalComposerContext()
  const initialized = useRef(false)
  const synchronized = useRef('')
  const latest = useRef({ editable, commands, onMarkdownChange, onCaretChange })
  latest.current = { editable, commands, onMarkdownChange, onCaretChange }

  useEffect(() => {
    const applyExternal = (value: string): void => {
      editor.update(() => {
        $convertFromMarkdownString(value, MARKDOWN_TRANSFORMERS)
        $getRoot().selectEnd()
      }, { tag: EXTERNAL_TAG })
    }
    if (!initialized.current) {
      initialized.current = true
      synchronized.current = markdown
      if (markdown !== '') applyExternal(markdown)
      return
    }
    if (markdown === synchronized.current) return
    let current = ''
    editor.getEditorState().read(() => { current = $convertToMarkdownString(MARKDOWN_TRANSFORMERS) })
    synchronized.current = markdown
    if (current === markdown) return
    applyExternal(markdown)
  }, [editor, markdown])

  useEffect(() => {
    return editor.registerUpdateListener(({ editorState, tags }) => {
      const next = editorState.read(() => $convertToMarkdownString(MARKDOWN_TRANSFORMERS))
      latest.current.onCaretChange?.(readCaretMarkdownOffset(editor, next))
      if (tags.has(EXTERNAL_TAG)) return
      if (!tags.has(BLOCK_SHORTCUT_TAG) && editorState.read($hasLineStartBlockShortcut)) {
        editor.update(() => {
          if ($applyLineStartBlockShortcut()) $addUpdateTag(BLOCK_SHORTCUT_TAG)
        })
      }
      if (next === synchronized.current) return
      synchronized.current = next
      latest.current.onMarkdownChange(next)
    })
  }, [editor])

  useEffect(() => {
    editor.setEditable(editable)
  }, [editor, editable])

  useEffect(() => {
    if (!editable) return
    const frame = requestAnimationFrame(() => {
      const active = document.activeElement
      if (active !== null && active !== document.body && active !== editor.getRootElement()) return
      editor.focus()
    })
    return () => { cancelAnimationFrame(frame) }
  }, [editor, editable])

  useEffect(() => {
    return editor.registerCommand(KEY_SPACE_COMMAND, (event) => {
      if (isComposing(event)) return false
      const consumed = latest.current.commands.space()
      if (!consumed) return false
      event.preventDefault()
      return true
    }, COMMAND_PRIORITY_CRITICAL)
  }, [editor])

  useEffect(() => editor.registerCommand(KEY_ARROW_UP_COMMAND, (event) => {
    const composing = isComposing(event)
    if (latest.current.commands.arbitrate('up', composing) !== 'pass') {
      event.preventDefault()
      return true
    }
    if (composing || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return false
    if (!editor.getEditorState().read(caretAtDraftEnd)) return false
    if (!latest.current.commands.recallHistory('older')) return false
    event.preventDefault()
    return true
  }, COMMAND_PRIORITY_CRITICAL), [editor])

  useEffect(() => editor.registerCommand(KEY_ARROW_DOWN_COMMAND, (event) => {
    const composing = isComposing(event)
    if (latest.current.commands.arbitrate('down', composing) !== 'pass') {
      event.preventDefault()
      return true
    }
    if (composing || event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return false
    if (!editor.getEditorState().read(caretAtDraftEnd)) return false
    if (!latest.current.commands.recallHistory('newer')) return false
    event.preventDefault()
    return true
  }, COMMAND_PRIORITY_CRITICAL), [editor])

  useEffect(() => editor.registerCommand(KEY_TAB_COMMAND, (event) => {
    const outcome = latest.current.commands.arbitrate(event.shiftKey ? 'tabBack' : 'tab', isComposing(event))
    if (outcome === 'pass') return false
    event.preventDefault()
    return true
  }, COMMAND_PRIORITY_CRITICAL), [editor])

  useEffect(() => editor.registerCommand(KEY_ESCAPE_COMMAND, (event) => {
    latest.current.commands.dismissPopup()
    if (latest.current.commands.arbitrate('escape', isComposing(event)) === 'consumed') {
      event.preventDefault()
      return true
    }
    return false
  }, COMMAND_PRIORITY_CRITICAL), [editor])

  useEffect(() => editor.registerCommand(KEY_ENTER_COMMAND, (event) => {
    if (event !== null) {
      const altGraph = typeof event.getModifierState === 'function' && event.getModifierState('AltGraph')
      if (event.altKey || altGraph || (event.ctrlKey && event.metaKey)
        || (event.shiftKey && (event.ctrlKey || event.metaKey))) return true
      if (event.shiftKey) return false
      if (isComposing(event)) return true
    }
    if (latest.current.commands.arbitrate('enter', false) !== 'pass') {
      event?.preventDefault()
      return true
    }
    const accelerated = event?.ctrlKey === true || event?.metaKey === true
    if (!accelerated) {
      let submitHere = false
      editor.getEditorState().read(() => {
        const selection = $getSelection()
        if (!$isRangeSelection(selection)) return
        submitHere = topLevelOf(selection.anchor.getNode()).getType() === 'paragraph'
      })
      if (!submitHere) return false
    }
    event?.preventDefault()
    if (!latest.current.commands.canSubmit()) return true
    if (event?.repeat === true) return true
    latest.current.commands.submit(accelerated)
    return true
  }, COMMAND_PRIORITY_CRITICAL), [editor])

  useEffect(() => {
    return editor.registerCommand(PASTE_COMMAND, (event) => {
      const clipboard = (event as ClipboardEvent).clipboardData ?? null
      const files = clipboard === null ? [] : [...clipboard.files]
      if (files.length > 0) latest.current.commands.intakeFiles?.(files)
      const text = clipboard?.getData('text/plain') ?? ''
      if (text === '') {
        if (files.length === 0) return false
        event.preventDefault()
        return true
      }
      if (!looksLikeMarkdown(text)) return false
      let inCode = false
      editor.getEditorState().read(() => {
        const selection = $getSelection()
        if ($isRangeSelection(selection)) inCode = topLevelOf(selection.anchor.getNode()).getType() === 'code'
      })
      if (inCode) return false
      event.preventDefault()
      editor.update(() => {
        $insertNodes($generateNodesFromMarkdownString(text, MARKDOWN_TRANSFORMERS))
      })
      return true
    }, COMMAND_PRIORITY_HIGH)
  }, [editor])

  return (
    <div className="fm-editorField">
      <RichTextPlugin
        contentEditable={(
          <ContentEditable
            className="fm-contentEditable"
            aria-label={ariaLabel || t('editorLabel')}
            aria-multiline="true"
            spellCheck={false}
          />
        )}
        placeholder={<span className="fm-placeholder">{placeholder}</span>}
        ErrorBoundary={LexicalErrorBoundary}
      />
      <HistoryPlugin />
      <ListPlugin />
      <TabIndentationPlugin />
      <MarkdownShortcutPlugin transformers={MARKDOWN_TRANSFORMERS} />
    </div>
  )
}

export function MarkdownEditor(props: MarkdownEditorProps) {
  const initialConfig = useMemo(() => ({
    namespace: 'dsh-markdown-input',
    nodes: MARKDOWN_NODES,
    theme: MARKDOWN_THEME,
    editable: false,
    onError: (error: Error) => { console.error('[markdown-input] editor error', error) },
  }), [])
  return (
    <LexicalComposer initialConfig={initialConfig}>
      <EditorSurface {...props} />
    </LexicalComposer>
  )
}
