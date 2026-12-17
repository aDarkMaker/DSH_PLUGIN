import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { MarkdownBody } from '../src/client/MarkdownBody.tsx'

describe('MarkdownBody', () => {
  test('renders headings, lists, fenced code and inline emphasis', () => {
    const html = renderToStaticMarkup(
      <MarkdownBody source={'# Title\n\nA **bold** line with `code`.\n\n- one\n- two\n\n```ts\nconst a = 1\n```\n'} />,
    )
    expect(html).toContain('<h3 class="sr-mdHeading" data-level="1">Title</h3>')
    expect(html).toContain('<strong>bold</strong>')
    expect(html).toContain('<code>code</code>')
    expect(html).toContain('<ul class="sr-mdList"><li>one</li><li>two</li></ul>')
    expect(html).toContain('const a = 1')
    const extra = renderToStaticMarkup(<MarkdownBody source={'*italic* and ~~gone~~\n\n- [ ] todo'} />)
    expect(extra).toContain('<em>italic</em>')
    expect(extra).toContain('<del>gone</del>')
    expect(extra).toContain('☐')
  })

  test('renders safe links and keeps non-http links as text', () => {
    const html = renderToStaticMarkup(<MarkdownBody source={'[docs](https://example.com) [local](javascript:alert(1))'} />)
    expect(html).toContain('href="https://example.com"')
    expect(html).not.toContain('javascript:')
    expect(html).toContain('local')
  })
})
