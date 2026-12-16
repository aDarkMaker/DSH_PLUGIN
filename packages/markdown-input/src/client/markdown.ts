import type { EditorThemeClasses } from 'lexical'
import { HeadingNode, QuoteNode } from '@lexical/rich-text'
import { ListItemNode, ListNode } from '@lexical/list'
import { CodeHighlightNode, CodeNode } from '@lexical/code'
import { LinkNode } from '@lexical/link'
import {
  BOLD_ITALIC_STAR,
  BOLD_ITALIC_UNDERSCORE,
  BOLD_STAR,
  BOLD_UNDERSCORE,
  CHECK_LIST,
  CODE,
  HEADING,
  INLINE_CODE,
  ITALIC_STAR,
  ITALIC_UNDERSCORE,
  LINK,
  ORDERED_LIST,
  QUOTE,
  STRIKETHROUGH,
  UNORDERED_LIST,
} from '@lexical/markdown'

export const MARKDOWN_TRANSFORMERS = [
  HEADING,
  QUOTE,
  CODE,
  CHECK_LIST,
  UNORDERED_LIST,
  ORDERED_LIST,
  BOLD_ITALIC_STAR,
  BOLD_STAR,
  ITALIC_STAR,
  STRIKETHROUGH,
  INLINE_CODE,
  LINK,
  ITALIC_UNDERSCORE,
  BOLD_UNDERSCORE,
  BOLD_ITALIC_UNDERSCORE,
]

export const MARKDOWN_NODES = [
  HeadingNode,
  QuoteNode,
  ListNode,
  ListItemNode,
  CodeNode,
  CodeHighlightNode,
  LinkNode,
]

export const MARKDOWN_THEME = {
  paragraph: 'fm-paragraph',
  heading: { h1: 'fm-h1', h2: 'fm-h2', h3: 'fm-h3', h4: 'fm-h4', h5: 'fm-h5', h6: 'fm-h6' },
  quote: 'fm-quote',
  list: {
    ul: 'fm-ul',
    ol: 'fm-ol',
    listitem: 'fm-li',
    nested: { listitem: 'fm-liNested' },
  },
  text: {
    bold: 'fm-bold',
    italic: 'fm-italic',
    underline: 'fm-underline',
    strikethrough: 'fm-strike',
    code: 'fm-inlineCode',
    subscript: 'fm-subscript',
    superscript: 'fm-superscript',
    highlight: 'fm-highlight',
  },
  code: 'fm-code',
  link: 'fm-link',
} as unknown as EditorThemeClasses

const MARKDOWN_PATTERN = /(^|\n)\s{0,3}(#{1,6}\s|[-*+]\s|\d+[.)]\s|>\s|```)|\*\*[^*\n]+\*\*|__[^_\n]+__|`[^`\n]+`|~~[^~\n]+~~|\[[^\]\n]+\]\([^)\n]+\)/

export function looksLikeMarkdown(text: string): boolean {
  return MARKDOWN_PATTERN.test(text)
}
