import { describe, expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { UserMarkdownText } from '../src/client/user-markdown.tsx'

describe('UserMarkdownText', () => {
  test('renders the sent user text as Markdown in a conversation bubble', () => {
    const html = renderToStaticMarkup(
      <UserMarkdownText
        node={{ data: { text: '# Title\n\n- **bold** item\n- second\n\n`code`' } }}
        interactive
      />,
    )
    expect(html).toContain('fm-mdHeading')
    expect(html).toContain('Title')
    expect(html).toContain('<strong>bold</strong>')
    expect(html).toContain('<li>second</li>')
    expect(html).toContain('<code>code</code>')
    expect(html).not.toContain('**bold**')
    const more = renderToStaticMarkup(<UserMarkdownText node={{ data: { text: '- [x] done\n- [ ] todo\n\n*italic* and ~~gone~~' } }} interactive />)
    expect(more).toContain('fm-mdCheck')
    expect(more).toContain('☑')
    expect(more).toContain('<em>italic</em>')
    expect(more).toContain('<del>gone</del>')
  })

  test('keeps the plain single-line fallback for queue previews', () => {
    const html = renderToStaticMarkup(
      <UserMarkdownText node={{ data: { text: '# Title\n\n**bold**' } }} interactive={false} />,
    )
    expect(html).toBe('<span># Title\n\n**bold**</span>')
  })

  test('uses the rule display override and hides trimmed whitespace', () => {
    expect(renderToStaticMarkup(<UserMarkdownText node={{ data: { text: '   ', display: '' } }} interactive />)).toBe('')
    expect(renderToStaticMarkup(<UserMarkdownText node={{ data: { text: '   ', display: '**shown**' } }} interactive />)).toContain('<strong>shown</strong>')
  })
})
