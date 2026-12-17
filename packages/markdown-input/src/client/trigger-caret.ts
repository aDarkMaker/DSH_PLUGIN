import {
  $createRangeSelection,
  $getRoot,
  $getSelection,
  $isRangeSelection,
  type LexicalEditor,
  type LexicalNode,
} from 'lexical'
import { $convertSelectionToMarkdownString } from '@lexical/markdown'
import { MARKDOWN_TRANSFORMERS } from './markdown.ts'

/**
 * Caret offset in the Markdown string held by the official input machine.
 * Returns -1 when trigger menus must be suppressed (code, links, or a range
 * selection): the official controller only ever sees the draft's end.
 */
export function readCaretMarkdownOffset(editor: LexicalEditor, full: string): number | null {
  return editor.read(() => {
    const selection = $getSelection()
    if (!$isRangeSelection(selection)) return null
    if (!selection.isCollapsed()) return -1
    const anchor = selection.anchor
    let ancestor: LexicalNode | null = anchor.getNode()
    while (ancestor !== null) {
      const type = ancestor.getType()
      if (type === 'code' || type === 'link') return -1
      ancestor = ancestor.getParent()
    }

    const fromStart = $createRangeSelection()
    fromStart.anchor.set($getRoot().getKey(), 0, 'element')
    fromStart.focus.set(anchor.key, anchor.offset, anchor.type)
    let selected = ''
    try {
      selected = $convertSelectionToMarkdownString(MARKDOWN_TRANSFORMERS, fromStart)
    } catch {
      return null
    }
    let length = Math.min(selected.length, full.length)
    while (length > 0 && !full.startsWith(selected.slice(0, length))) {
      length--
      if (length === 0 && selected !== '') return -1
    }
    return length
  })
}
