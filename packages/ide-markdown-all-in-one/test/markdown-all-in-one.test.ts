import { describe, expect, test } from 'bun:test'
import { formatMarkdownTable, upsertTableOfContents } from '../src/client/markdown-commands.ts'

describe('Markdown All in One plugin', () => {
  test('builds a TOC and aligns Markdown tables', () => {
    const toc = upsertTableOfContents('# Title\n\n## Use\n\n```md\n# Not a heading\n```\n\n### More')
    expect(toc).toContain('- [Title](#title)')
    expect(toc).toContain('  - [Use](#use)')
    expect(toc).toContain('    - [More](#more)')
    expect(toc).not.toContain('Not a heading](#')
    const table = formatMarkdownTable('| a | b |\n| --- | --- |\n| x | longer |')
    expect(table).toBe('| a   | b      |\n| --- | ------ |\n| x   | longer |')
  })
})
