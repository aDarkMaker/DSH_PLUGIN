import type { ReactNode } from 'react'
import { registerIdeImagePreviewContribution } from '../../../ide/src/client/preview-extension-api.ts'
import { ImageDocumentBody } from './ImageDocumentBody.tsx'
import { ImageIdePreview } from './ImageIdePreview.tsx'
import {
  IMAGE_BINARY_EXTENSIONS, IMAGE_EXTENSIONS, IMAGE_PREVIEW_ID,
} from './image-formats.ts'
import { en, zh, NS, type Translate } from './locales.ts'

interface DocumentPreviewDefinition {
  readonly id: string
  readonly extensions: readonly string[]
  readonly binaryExtensions?: readonly string[]
  readonly priority?: 'builtin' | 'extension'
  readonly title: () => string
  readonly loading: 'text-pages' | 'bytes-complete' | 'renderer'
  readonly wrap?: boolean
}

interface SlotsService {
  inject(name: string, install: () => unknown): unknown
  register(options: Record<string, unknown> & { readonly name: string }, component: (props: any) => ReactNode): () => void
}

interface LocaleService {
  register(namespace: string, dictionaries: { readonly zh: Record<string, string>; readonly en: Record<string, string> }): () => void
  bind(namespace: string): Translate
}

interface ClientContext {
  readonly slots: SlotsService
  readonly locale: LocaleService
  readonly documentPreviews: { register(definition: DocumentPreviewDefinition): () => void }
  effect(work: () => unknown, label?: string): void
}

export const inject = ['slots', 'locale', 'documentPreviews']

export function apply(ctx: ClientContext): void {
  const t = ctx.locale.bind(NS)

  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'ide-image-preview: dictionaries')
  ctx.effect(() => ctx.documentPreviews.register({
    id: IMAGE_PREVIEW_ID,
    extensions: IMAGE_EXTENSIONS,
    binaryExtensions: IMAGE_BINARY_EXTENSIONS,
    priority: 'extension',
    title: () => t('renderer'),
    loading: 'bytes-complete',
    wrap: false,
  }), 'ide-image-preview: document renderer')
  ctx.effect(() => ctx.slots.inject('sidebar.right.tab.document', () => ctx.slots.register({
    name: 'sidebar.right.tab.document',
    key: IMAGE_PREVIEW_ID,
    locale: NS,
  }, ImageDocumentBody)), 'ide-image-preview: document body')
  ctx.effect(() => registerIdeImagePreviewContribution({
    id: IMAGE_PREVIEW_ID,
    extensions: IMAGE_EXTENSIONS,
    render: context => <ImageIdePreview key={context.path} context={context} t={t} />,
  }), 'ide-image-preview: IDE preview')
}
