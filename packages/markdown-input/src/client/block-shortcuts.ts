import {
  $createParagraphNode,
  $getRoot,
  $getSelection,
  $isLineBreakNode,
  $isParagraphNode,
  $isRangeSelection,
  $isTextNode,
  type ElementNode,
  type LexicalNode,
  type TextNode,
} from 'lexical'
import type { ElementTransformer } from '@lexical/markdown'
import { MARKDOWN_TRANSFORMERS } from './markdown.ts'

const ELEMENT_TRANSFORMERS = MARKDOWN_TRANSFORMERS.filter(
  (transformer): transformer is ElementTransformer => transformer.type === 'element',
)

interface LineStartMatch {
  readonly anchorNode: TextNode
  readonly parent: ElementNode
  readonly lineBreak: LexicalNode
  readonly transformer: ElementTransformer
  readonly match: RegExpMatchArray
  readonly anchorOffset: number
}

/**
 * A Shift+Enter line break stays inside the paragraph, so Lexical's block
 * transformer never sees the next line as a block start. Find that line
 * before the trailing space is committed so it can be promoted on its own.
 */
function findLineStartMatch(): LineStartMatch | null {
  const selection = $getSelection()
  if (!$isRangeSelection(selection) || !selection.isCollapsed()) return null
  const anchorNode = selection.anchor.getNode()
  if (!$isTextNode(anchorNode)) return null
  const parent = anchorNode.getParent()
  if (parent === null || !$isParagraphNode(parent)) return null
  if (parent.getParent() !== $getRoot()) return null

  let previous = anchorNode.getPreviousSibling()
  while (previous !== null && $isTextNode(previous) && previous.getTextContentSize() === 0) {
    previous = previous.getPreviousSibling()
  }
  if (previous === null || !$isLineBreakNode(previous)) return null

  const anchorOffset = selection.anchor.offset
  const text = anchorNode.getTextContent()
  if (anchorOffset === 0 || text[anchorOffset - 1] !== ' ') return null
  for (const transformer of ELEMENT_TRANSFORMERS) {
    const match = text.match(transformer.regExp)
    if (match === null || match[0].length !== anchorOffset) continue
    return { anchorNode, parent, lineBreak: previous, transformer, match, anchorOffset }
  }
  return null
}

export function $hasLineStartBlockShortcut(): boolean {
  return findLineStartMatch() !== null
}

/**
 * Promote the text after a line break into the block its Markdown prefix
 * names. The paragraph above keeps its text; the promoted line becomes a
 * sibling block with the caret at the start of its new content.
 */
export function $applyLineStartBlockShortcut(): boolean {
  const found = findLineStartMatch()
  if (found === null) return false
  const { anchorNode, parent, lineBreak, transformer, match, anchorOffset } = found
  const nextSiblings = anchorNode.getNextSiblings()
  const [leading, remainder] = anchorNode.splitText(anchorOffset)
  if (leading === undefined) return false
  const children = remainder ? [remainder, ...nextSiblings] : nextSiblings
  const before = parent.getChildren().slice(0, lineBreak.getIndexWithinParent())
  const prefixEmpty = before.every(node => $isTextNode(node) && node.getTextContent().trim() === '')

  if (prefixEmpty) {
    lineBreak.remove()
    transformer.replace(parent, children, match, false)
    leading.remove()
    return true
  }

  const next = $createParagraphNode()
  parent.insertAfter(next)
  const promoted = parent.getChildren().slice(lineBreak.getIndexWithinParent() + 1)
  next.append(...promoted)
  lineBreak.remove()
  transformer.replace(next, children, match, false)
  leading.remove()
  return true
}
