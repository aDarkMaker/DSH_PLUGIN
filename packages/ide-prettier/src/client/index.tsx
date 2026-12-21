import remote from '@adarkmaker/dsh-plugin-ide-prettier/remote'
import { registerIdeEditorContribution } from '../../../ide/src/client/editor-extension-api.ts'
import type { IdePrettierFormatRequest, IdePrettierFormatResult } from '../types.ts'

const PRETTIER_EXTENSIONS = new Set([
  'js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx', 'mts', 'cts', 'json', 'jsonc', 'css', 'scss', 'less',
  'html', 'htm', 'md', 'markdown', 'mdx', 'yaml', 'yml', 'graphql', 'gql',
])

interface RemoteResponse<T> {
  readonly ok: boolean
  readonly value?: T
  readonly error?: unknown
}

interface PrettierRemote {
  prettierFormat(request: IdePrettierFormatRequest, signal?: AbortSignal): Promise<RemoteResponse<IdePrettierFormatResult>>
}

interface ClientScope {
  readonly remote: {
    $mount(contribution: unknown): Promise<unknown>
    idePrettier?: PrettierRemote
  }
  effect(work: () => (() => void) | void, label?: string): void
}

function responseError(response: RemoteResponse<unknown>): string {
  const error = response.error
  if (error instanceof Error) return error.message
  if (typeof error === 'string') return error
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message
  return 'The Host formatting request failed.'
}

function filepathFor(root: string | null, path: string): string {
  if (root === null || root === '') return path
  const separator = root.includes('\\') && !root.includes('/') ? '\\' : '/'
  return `${root.replace(/[\\/]+$/, '')}${separator}${path}`
}

interface ClientContext extends ClientScope {
  inject(dependencies: string[], callback: (scope: ClientScope) => void): unknown
}

export const inject = ['remote']

export async function apply(ctx: ClientContext): Promise<void> {
  await ctx.remote.$mount(remote)
  ctx.inject(['remote.idePrettier'], scope => {
    const service = scope.remote.idePrettier
    if (service === undefined) return
    scope.effect(() => registerIdeEditorContribution({
      id: 'ide-prettier',
      commands: [{
        id: 'prettier.format',
        label: 'Format',
        title: 'Format document with Prettier (Shift+Alt+F)',
        shortcut: 'Shift-Alt-f',
        when: context => PRETTIER_EXTENSIONS.has(context.extension),
        async run(context) {
          const response = await service.prettierFormat(
            { filepath: filepathFor(context.root, context.path), content: context.content },
            new AbortController().signal,
          )
          if (!response.ok) {
            context.notify(responseError(response), 'error')
            return
          }
          const result = response.value
          if (result === undefined || !result.ok) {
            context.notify(result === undefined ? 'Formatting failed.' : result.error, 'error')
            return
          }
          if (!result.value.changed) {
            context.notify('Already formatted')
            return
          }
          context.setContent(result.value.content)
          context.notify('Formatted document')
        },
      }],
    }), 'ide-prettier: contribution')
  })
}
