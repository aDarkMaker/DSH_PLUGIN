import { describe, expect, test } from 'bun:test'
import {
  imageExtensionOfName, imageMimeForName, imageNameOfAddress, imageNameOfPath,
} from '../src/client/image-formats.ts'

describe('image preview format helpers', () => {
  test('resolves image names and MIME types from POSIX paths and file addresses', () => {
    expect(imageNameOfPath('assets/logo.PNG')).toBe('logo.PNG')
    expect(imageExtensionOfName('logo.PNG')).toBe('png')
    expect(imageMimeForName('logo.PNG')).toBe('image/png')
    expect(imageNameOfAddress('dsh-resource://file/session/s-1/assets/logo.svg')).toBe('logo.svg')
    expect(imageMimeForName('logo.svg')).toBe('image/svg+xml')
    expect(imageMimeForName('cover.avif')).toBe('image/avif')
  })

  test('decodes encoded file names from sidebar addresses', () => {
    const address = 'dsh-resource://file/session/s-1/assets/my%20logo%20%E5%9B%BE.png'
    expect(imageNameOfAddress(address)).toBe('my logo 图.png')
    expect(imageMimeForName(imageNameOfAddress(address))).toBe('image/png')
  })
})
