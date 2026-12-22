import { describe, expect, test } from 'bun:test'
import type { ReactNode } from 'react'
import { ideImagePreviewFor, getIdeImagePreviewContributions } from '../../ide/src/client/preview-extension-api.ts'
import { ImageDocumentBody } from '../src/client/ImageDocumentBody.tsx'
import { apply, inject } from '../src/client/index.tsx'
import {
  IMAGE_BINARY_EXTENSIONS, IMAGE_EXTENSIONS, IMAGE_PREVIEW_ID,
} from '../src/client/image-formats.ts'

describe('image preview plugin registration', () => {
  test('registers one image renderer for the right sidebar and the IDE', () => {
    const cleanups: (() => void)[] = []
    const definitions: any[] = []
    const slotRegistrations: { readonly options: any; readonly component: (props: any) => ReactNode }[] = []
    const dictionaries: { readonly zh: Record<string, string>; readonly en: Record<string, string> }[] = []
    const ctx = {
      effect(work: () => unknown) {
        const cleanup = work()
        if (typeof cleanup === 'function') cleanups.push(cleanup as () => void)
      },
      locale: {
        register(_namespace: string, values: { readonly zh: Record<string, string>; readonly en: Record<string, string> }) {
          dictionaries.push(values)
          return () => {}
        },
        bind() {
          return (key: string) => key
        },
      },
      documentPreviews: {
        register(definition: any) {
          definitions.push(definition)
          return () => {}
        },
      },
      slots: {
        inject(_name: string, install: () => unknown) {
          return install()
        },
        register(options: any, component: (props: any) => ReactNode) {
          slotRegistrations.push({ options, component })
          return () => {}
        },
      },
    }

    apply(ctx)
    expect(inject).toEqual(['slots', 'locale', 'documentPreviews'])
    expect(dictionaries).toHaveLength(1)
    expect(dictionaries[0]?.zh['renderer']).toBe('图片预览')

    const definition = definitions[0]
    expect(definition?.id).toBe(IMAGE_PREVIEW_ID)
    expect(definition?.extensions).toEqual([...IMAGE_EXTENSIONS])
    expect(definition?.binaryExtensions).toEqual([...IMAGE_BINARY_EXTENSIONS])
    expect(definition?.priority).toBe('extension')
    expect(definition?.loading).toBe('bytes-complete')
    expect(definition?.title()).toBe('renderer')

    expect(slotRegistrations).toHaveLength(1)
    expect(slotRegistrations[0]?.options.name).toBe('sidebar.right.tab.document')
    expect(slotRegistrations[0]?.options.key).toBe(IMAGE_PREVIEW_ID)
    expect(slotRegistrations[0]?.component).toBe(ImageDocumentBody)

    const contributions = getIdeImagePreviewContributions()
    expect(ideImagePreviewFor('assets/logo.PNG', contributions)?.id).toBe(IMAGE_PREVIEW_ID)
    expect(ideImagePreviewFor('assets/logo.svg', contributions)?.id).toBe(IMAGE_PREVIEW_ID)
    expect(ideImagePreviewFor('notes.txt', contributions)).toBeUndefined()

    for (const cleanup of cleanups.reverse()) cleanup()
    expect(getIdeImagePreviewContributions().some(value => value.id === IMAGE_PREVIEW_ID)).toBe(false)
  })
})
