import { describe, expect, test } from 'bun:test'
import { createHeadlessEditor } from '@lexical/headless'
import {
  $addUpdateTag,
  $createParagraphNode,
  $createTextNode,
  $getRoot,
  $getSelection,
  $isElementNode,
  $isRangeSelection,
  $isTextNode,
  type LexicalEditor,
  type LexicalNode,
} from 'lexical'
import { registerMarkdownShortcuts, $convertToMarkdownString } from '@lexical/markdown'
import { MARKDOWN_NODES, MARKDOWN_TRANSFORMERS } from '../src/client/markdown.ts'
import { $applyLineStartBlockShortcut, $hasLineStartBlockShortcut } from '../src/client/block-shortcuts.ts'

function createTypingEditor(): LexicalEditor {
  const editor = createHeadlessEditor({
    namespace: 'markdown-input-block-test',
    nodes: MARKDOWN_NODES,
    onError: (error) => { throw error },
  })
  registerMarkdownShortcuts(editor, MARKDOWN_TRANSFORMERS)
  editor.registerUpdateListener(({ editorState, tags }) => {
    if (tags.has('fm-block-shortcut')) return
    if (!editorState.read($hasLineStartBlockShortcut)) return
    editor.update(() => {
      if ($applyLineStartBlockShortcut()) $addUpdateTag('fm-block-shortcut')
    })
  })
  editor.update(() => {
    const paragraph = $createParagraphNode()
    paragraph.append($createTextNode(''))
    $getRoot().append(paragraph)
    paragraph.selectStart()
  }, { discrete: true })
  return editor
}

const tick = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0))

async function type(editor: LexicalEditor, text: string): Promise<void> {
  for (const char of text) {
    editor.update(() => {
      const selection = $getSelection()
      if (!$isRangeSelection(selection)) throw new Error('no selection')
      selection.insertText(char)
    }, { discrete: true })
    await tick()
  }
}

async function newLine(editor: LexicalEditor): Promise<void> {
  editor.update(() => {
    const selection = $getSelection()
    if (!$isRangeSelection(selection)) throw new Error('no selection')
    selection.insertLineBreak()
  }, { discrete: true })
  await tick()
}

function shape(editor: LexicalEditor): unknown[] {
  return editor.getEditorState().read(() => $getRoot().getChildren().map((node: LexicalNode) => {
    if (!$isElementNode(node)) return { type: node.getType() }
    const children = node.getChildren().map(child => ({
      type: child.getType(),
      text: child.getTextContent(),
      ...($isTextNode(child) ? {} : { children: $isElementNode(child) ? child.getChildren().map(grandchild => grandchild.getType()) : [] }),
    }))
    return { type: node.getType(), listType: node.getType() === 'list' ? node.getListType() : undefined, children }
  }))
}

function markdown(editor: LexicalEditor): string {
  return editor.getEditorState().read(() => $convertToMarkdownString(MARKDOWN_TRANSFORMERS))
}

describe('line-start Markdown shortcuts after Shift+Enter', () => {
  test('still formats a bullet on the first line', async () => {
    const editor = createTypingEditor()
    await type(editor, '- ')
    expect(shape(editor)).toMatchObject([{ type: 'list', listType: 'bullet' }])
  })

  test('turns a bullet typed after existing text and a line break into a list', async () => {
    const editor = createTypingEditor()
    await type(editor, 'hello')
    await newLine(editor)
    await type(editor, '- ')
    expect(shape(editor)).toMatchObject([
      { type: 'paragraph', children: [{ type: 'text', text: 'hello' }] },
      { type: 'list', listType: 'bullet' },
    ])
    await type(editor, 'item')
    expect(markdown(editor)).toBe('hello\n\n- item')
  })

  test('keeps text before and after the promoted line', async () => {
    const editor = createTypingEditor()
    await type(editor, 'before')
    await newLine(editor)
    await type(editor, 'after')
    await newLine(editor)
    await type(editor, '# ')
    expect(shape(editor)).toMatchObject([
      { type: 'paragraph' },
      { type: 'heading' },
    ])
    expect(markdown(editor)).toBe('before\nafter\n\n# ')
  })

  test('supports ordered lists, quotes and task lists', async () => {
    for (const [marker, typeName, extra] of [
      ['1. ', 'list', 'number'],
      ['> ', 'quote', undefined],
      ['[ ] ', 'list', 'check'],
    ] as const) {
      const editor = createTypingEditor()
      await type(editor, 'text')
      await newLine(editor)
      await type(editor, marker)
      expect(shape(editor)).toMatchObject([
        { type: 'paragraph' },
        { type: typeName, ...(extra === undefined ? {} : { listType: extra }) },
      ])
    }
  })

  test('does not leave an empty paragraph when the line break opens the draft', async () => {
    const editor = createTypingEditor()
    await newLine(editor)
    await type(editor, '- ')
    expect(shape(editor)).toMatchObject([{ type: 'list', listType: 'bullet' }])
  })

  test('leaves ordinary lines and mid-line dashes untouched', async () => {
    const editor = createTypingEditor()
    await type(editor, 'hello')
    await newLine(editor)
    await type(editor, 'a - ')
    expect(shape(editor)).toMatchObject([{ type: 'paragraph' }])
    expect(markdown(editor)).toBe('hello\na - ')
  })
})
