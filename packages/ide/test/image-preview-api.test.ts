import { describe, expect, test } from 'bun:test'
import {
  getIdeImagePreviewContributions, ideImagePreviewFor, imagePreviewExtension,
  registerIdeImagePreviewContribution, subscribeIdeImagePreviewContributions,
} from '../src/client/preview-extension-api.ts'

describe('IDE image preview contributions', () => {
  test('matches extensions case-insensitively and notifies subscribers on registration and disposal', () => {
    let notifications = 0
    const unsubscribe = subscribeIdeImagePreviewContributions(() => { notifications += 1 })
    const contribution = {
      id: 'ide-image-preview-test',
      extensions: ['PNG', '.jpg'],
      render: () => null,
    }
    const dispose = registerIdeImagePreviewContribution(contribution)
    try {
      expect(getIdeImagePreviewContributions()).toContain(contribution)
      expect(ideImagePreviewFor('assets/Cover.PNG', getIdeImagePreviewContributions())).toBe(contribution)
      expect(ideImagePreviewFor('assets/photo.JPG', getIdeImagePreviewContributions())).toBe(contribution)
      expect(ideImagePreviewFor('assets/logo.svg', getIdeImagePreviewContributions())).toBeUndefined()
      expect(ideImagePreviewFor('without-extension', getIdeImagePreviewContributions())).toBeUndefined()
      expect(notifications).toBe(1)

      dispose()
      expect(getIdeImagePreviewContributions()).not.toContain(contribution)
      expect(notifications).toBe(2)
    } finally {
      dispose()
      unsubscribe()
    }
  })

  test('extracts only the final extension from an IDE path', () => {
    expect(imagePreviewExtension('images/a.b.svg')).toBe('svg')
    expect(imagePreviewExtension('images/icon.PNG')).toBe('png')
    expect(imagePreviewExtension('images/icon')).toBe('')
  })
})
