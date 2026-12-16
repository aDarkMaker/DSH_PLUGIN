import { describe, expect, test } from 'bun:test'
import { createHeadlessEditor } from '@lexical/headless'
import { $getRoot, type LexicalEditor } from 'lexical'
import { $convertFromMarkdownString, $convertToMarkdownString } from '@lexical/markdown'
import { referencesAfterEdit } from '../src/client/draft-sync.ts'
import { MARKDOWN_NODES, MARKDOWN_TRANSFORMERS, looksLikeMarkdown } from '../src/client/markdown.ts'

function roundtrip(markdown: string): string {
  const editor: LexicalEditor = createHeadlessEditor({ namespace: 'markdown-input-test', nodes: MARKDOWN_NODES })
  let output = ''
  editor.update(() => {
    $convertFromMarkdownString(markdown, MARKDOWN_TRANSFORMERS)
    output = $convertToMarkdownString(MARKDOWN_TRANSFORMERS)
  }, { onError: (error) => { throw error } })
  return output
}

describe('Markdown transformations', () => {
  test('round-trips the supported block and inline syntax', () => {
    const sample = [
      '## Heading',
      '',
      '**bold** and *italic* and ~~deleted~~ and `code`',
      '',
      '- bullet one',
      '- bullet two',
      '',
      '1. first',
      '2. second',
      '',
      '- [ ] task',
      '- [x] done',
      '',
      '> quoted text',
      '',
      '```js',
      'const sum = 1 < 2;',
      '```',
      '',
      '[site](https://example.com)',
    ].join('\n')
    expect(roundtrip(sample)).toBe(sample)
  })

  test('preserves ordinary multi-line text and escapes literal code through the parser', () => {
    expect(roundtrip('one\ntwo\nthree')).toBe('one\ntwo\nthree')
    expect(roundtrip('**a literal star**')).toBe('**a literal star**')
    expect(roundtrip('')).toBe('')
  })
})

describe('draft reference sync', () => {
  const reference = {
    occurrenceId: 1,
    source: 'reference',
    ref: '@src/app.ts',
    offset: 6,
    length: 11,
    label: 'app.ts',
    clipboardText: '@src/app.ts',
  }

  test('keeps reference offsets valid while the text around them changes', () => {
    expect(referencesAfterEdit('hello @src/app.ts', 'hello @src/app.ts!', [reference])[0]?.offset).toBe(6)
    expect(referencesAfterEdit('hello @src/app.ts', 'hello there @src/app.ts', [reference])[0]?.offset).toBe(12)
    expect(referencesAfterEdit('hello @src/app.ts', 'hello @src/app.ts and more', [reference])[0]?.offset).toBe(6)
  })

  test('drops a reference whose own text was edited', () => {
    expect(referencesAfterEdit('hello @src/app.ts', 'hello @src/app.js', [reference])).toEqual([])
  })

  test('does not carry browser occurrence ids into the semantic draft', () => {
    const [copy] = referencesAfterEdit('hello @src/app.ts', 'hello @src/app.ts!', [reference])
    expect(copy).not.toHaveProperty('occurrenceId')
    expect(copy).toMatchObject({ source: 'reference', offset: 6, clipboardText: '@src/app.ts' })
  })

  test('detects markdown-looking pasted text', () => {
    expect(looksLikeMarkdown('# heading')).toBe(true)
    expect(looksLikeMarkdown('- [ ] task')).toBe(true)
    expect(looksLikeMarkdown('just a sentence')).toBe(false)
  })
})
