import { expect, test } from 'bun:test'
import { createHeadlessEditor } from '@lexical/headless'
import { $getRoot, $isTextNode, type LexicalEditor, type TextNode } from 'lexical'
import { $convertFromMarkdownString, $convertToMarkdownString } from '@lexical/markdown'
import { MARKDOWN_NODES, MARKDOWN_TRANSFORMERS } from '../src/client/markdown.ts'
import { readCaretMarkdownOffset } from '../src/client/trigger-caret.ts'

interface TextEntry { readonly node: TextNode; readonly text: string }

function editorWith(markdown: string): { editor: LexicalEditor; full: string; texts: TextEntry[] } {
  const editor = createHeadlessEditor({ namespace: 'caret-test', nodes: MARKDOWN_NODES, onError: (error) => { throw error } })
  editor.update(() => {
    $convertFromMarkdownString(markdown, MARKDOWN_TRANSFORMERS)
    $getRoot().selectStart()
  }, { discrete: true })
  const full = editor.getEditorState().read(() => $convertToMarkdownString(MARKDOWN_TRANSFORMERS))
  const texts = editor.getEditorState().read(() => $getRoot().getAllTextNodes().map(node => ({ node, text: node.getTextContent() })))
  return { editor, full, texts }
}

function caretAt(editor: LexicalEditor, node: TextNode, offset: number): void {
  editor.update(() => { node.select(offset, offset) }, { discrete: true })
}

test('reports the caret inside plain text and list items', () => {
  const { editor, full, texts } = editorWith('hello /world')
  for (let offset = 0; offset <= 'hello /world'.length; offset++) {
    caretAt(editor, texts[0]!.node, offset)
    expect(readCaretMarkdownOffset(editor, full)).toBe(offset)
  }

  const list = editorWith('- alpha\n- beta')
  const alpha = list.texts[0]!
  for (let offset = 0; offset <= alpha.text.length; offset++) {
    caretAt(list.editor, alpha.node, offset)
    expect(readCaretMarkdownOffset(list.editor, list.full)).toBe(list.full.indexOf('alpha') + offset)
  }
})

test('strips balanced formatting markers around the caret', () => {
  const { editor, full, texts } = editorWith('## Head **bold** tail')
  const bold = texts.find(entry => entry.text === 'bold')!
  caretAt(editor, bold.node, 1)
  expect(readCaretMarkdownOffset(editor, full)).toBe(full.indexOf('bold') + 1)
  caretAt(editor, bold.node, 3)
  expect(readCaretMarkdownOffset(editor, full)).toBe(full.indexOf('bold') + 3)
})

test('suppresses triggers inside a fenced code block', () => {
  const { editor, full, texts } = editorWith('```js\nconst a = 1\nconst b = 2\n```')
  const firstLine = texts.find(entry => entry.text.includes('const a'))!
  caretAt(editor, firstLine.node, 3)
  expect(readCaretMarkdownOffset(editor, full)).toBe(-1)
})

test('suppresses triggers inside a link label', () => {
  const { editor, full, texts } = editorWith('[site](https://example.com) tail')
  const label = texts.find(entry => entry.text === 'site')!
  caretAt(editor, label.node, 2)
  expect(readCaretMarkdownOffset(editor, full)).toBe(-1)
})
