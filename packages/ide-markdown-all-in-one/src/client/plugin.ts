import { registerIdeEditorContribution } from '../../../ide/src/client/editor-extension-api.ts'
import { formatMarkdownTable, markdownEditingExtensions, upsertTableOfContents } from './markdown-commands.ts'

const MARKDOWN_EXTENSIONS = new Set(['md', 'mdx', 'markdown'])

export function registerPlugin(): () => void {
  return registerIdeEditorContribution({
    id: 'ide-markdown-all-in-one',
    createExtensions: context => MARKDOWN_EXTENSIONS.has(context.extension) ? markdownEditingExtensions(context) : null,
    commands: [
      {
        id: 'markdown.insertTableOfContents',
        label: 'TOC',
        title: 'Insert or update Markdown table of contents',
        when: context => MARKDOWN_EXTENSIONS.has(context.extension),
        run(context) {
          const next = upsertTableOfContents(context.content)
          if (next === context.content) {
            context.notify('No Markdown headings found', 'info')
            return
          }
          context.setContent(next)
          context.notify('Updated table of contents')
        },
      },
      {
        id: 'markdown.formatTables',
        label: 'Table',
        title: 'Format Markdown tables',
        when: context => MARKDOWN_EXTENSIONS.has(context.extension),
        run(context) {
          const next = formatMarkdownTable(context.content)
          if (next === context.content) {
            context.notify('No Markdown tables found', 'info')
            return
          }
          context.setContent(next)
          context.notify('Formatted Markdown tables')
        },
      },
    ],
  })
}
