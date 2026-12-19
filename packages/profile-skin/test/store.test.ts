import { afterEach, describe, expect, test } from 'bun:test'
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { ProfileSkinStore } from '../src/store.ts'

const temporary: string[] = []

async function storeInTemporaryDirectory(): Promise<{ readonly store: ProfileSkinStore; readonly directory: string }> {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'dsh-profile-skin-test-'))
  temporary.push(directory)
  return { store: new ProfileSkinStore(directory), directory }
}

const pngDataUrl = `data:image/png;base64,${Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('fixture'),
]).toString('base64')}`

afterEach(async () => {
  await Promise.all(temporary.splice(0).map(directory => rm(directory, { recursive: true, force: true })))
})

describe('ProfileSkinStore', () => {
  test('returns a disabled official snapshot before first save', async () => {
    const { store } = await storeInTemporaryDirectory()
    const result = await store.get()
    expect(result).toEqual({
      ok: true,
      snapshot: {
        enabled: false,
        brandingEnabled: false,
        brand: 'claude',
        nickname: '',
        avatarKind: 'official',
        avatarRevision: '',
        customAvatarDataUrl: '',
        backgroundRevision: '',
        customBackgroundDataUrl: '',
      },
    })
  })

  test('validates nickname and empty customization', async () => {
    const { store } = await storeInTemporaryDirectory()
    expect(await store.save({ enabled: true, nickname: 'bad\nname', avatarKind: 'official' }))
      .toMatchObject({ ok: false, error: { code: 'nickname-invalid' } })
    expect(await store.save({ enabled: true, nickname: 'x'.repeat(33), avatarKind: 'official' }))
      .toMatchObject({ ok: false, error: { code: 'nickname-too-long' } })
    expect(await store.save({ enabled: true, nickname: '  ', avatarKind: 'official' }))
      .toMatchObject({ ok: false, error: { code: 'nothing-customized' } })
    expect(await store.save({ enabled: true, nickname: 'ok', avatarKind: 'custom' }))
      .toMatchObject({ ok: false, error: { code: 'avatar-required' } })
  })

  test('persists a trimmed nickname and keeps a custom image available after switching to the account avatar', async () => {
    const { store, directory } = await storeInTemporaryDirectory()
    const saved = await store.save({
      enabled: true,
      nickname: '  小橙  ',
      avatarKind: 'custom',
      customAvatarDataUrl: pngDataUrl,
    })
    expect(saved.ok).toBe(true)
    expect(saved.snapshot).toMatchObject({
      enabled: true,
      nickname: '小橙',
      avatarKind: 'custom',
      customAvatarDataUrl: pngDataUrl,
    })
    expect((await readdir(directory)).sort()).toEqual([expect.stringMatching(/^avatar-.*\.png$/), 'skin.json'].sort())
    const official = await store.save({ enabled: true, nickname: '小橙', avatarKind: 'official' })
    expect(official.ok).toBe(true)
    expect(official.snapshot).toMatchObject({
      avatarKind: 'official',
      customAvatarDataUrl: pngDataUrl,
    })
    const reread = await new ProfileSkinStore(directory).get()
    expect(reread.snapshot).toEqual(official.snapshot)
  })

  test('rejects malformed or oversized image data without writing state', async () => {
    const { store, directory } = await storeInTemporaryDirectory()
    expect(await store.save({ enabled: true, nickname: 'x', avatarKind: 'custom', customAvatarDataUrl: 'data:image/svg+xml;base64,PHN2Zy8+' }))
      .toMatchObject({ ok: false, error: { code: 'image-invalid' } })
    expect(await store.save({ enabled: true, nickname: 'x', avatarKind: 'custom', customAvatarDataUrl: pngDataUrl.replace('iVBOR', 'AAAAA') }))
      .toMatchObject({ ok: false, error: { code: 'image-invalid' } })
    expect(await readdir(directory)).toHaveLength(0)
  })

  test('persists, replaces and removes a standalone background image', async () => {
    const { store, directory } = await storeInTemporaryDirectory()
    const saved = await store.save({
      enabled: true,
      nickname: '',
      avatarKind: 'official',
      customBackgroundDataUrl: pngDataUrl,
    })
    expect(saved.ok).toBe(true)
    expect(saved.snapshot).toMatchObject({
      enabled: true,
      backgroundRevision: expect.stringMatching(/^background-.*\.png$/),
      customBackgroundDataUrl: pngDataUrl,
    })
    expect((await readdir(directory)).sort()).toEqual([expect.stringMatching(/^background-.*\.png$/), 'skin.json'].sort())
    const replaced = await store.save({
      enabled: true,
      nickname: '',
      avatarKind: 'official',
      customBackgroundDataUrl: pngDataUrl,
    })
    expect(replaced.ok).toBe(true)
    expect(replaced.snapshot?.backgroundRevision).not.toBe(saved.snapshot?.backgroundRevision)
    expect((await readdir(directory)).filter(name => name.startsWith('background-'))).toHaveLength(1)
    expect(await store.save({ enabled: true, nickname: '', avatarKind: 'official', removeBackground: true }))
      .toMatchObject({ ok: false, error: { code: 'nothing-customized' } })
    const removed = await store.save({ enabled: false, nickname: '', avatarKind: 'official', removeBackground: true })
    expect(removed.snapshot).toMatchObject({ enabled: false, backgroundRevision: '', customBackgroundDataUrl: '' })
    expect(await readdir(directory)).toEqual(['skin.json'])
  })

  test('rejects malformed background image data', async () => {
    const { store, directory } = await storeInTemporaryDirectory()
    expect(await store.save({
      enabled: true,
      nickname: '',
      avatarKind: 'official',
      customBackgroundDataUrl: 'data:image/svg+xml;base64,PHN2Zy8+',
    })).toMatchObject({ ok: false, error: { code: 'background-invalid' } })
    expect(await readdir(directory)).toHaveLength(0)
  })

  test('reset disables the skin and removes uploaded images', async () => {
    const { store, directory } = await storeInTemporaryDirectory()
    await store.save({
      enabled: true,
      nickname: 'x',
      avatarKind: 'custom',
      customAvatarDataUrl: pngDataUrl,
      customBackgroundDataUrl: pngDataUrl,
    })
    const reset = await store.reset()
    expect(reset.ok).toBe(true)
    expect(reset.snapshot).toMatchObject({
      enabled: false,
      brandingEnabled: false,
      brand: 'claude',
      nickname: '',
      avatarKind: 'official',
      customAvatarDataUrl: '',
      backgroundRevision: '',
      customBackgroundDataUrl: '',
    })
    expect(await readdir(directory)).toEqual(['skin.json'])
  })

  test('persists the independent brand replacement and keeps the old official brand as default', async () => {
    const { store } = await storeInTemporaryDirectory()
    const enabled = await store.save({
      enabled: false,
      nickname: '',
      avatarKind: 'official',
      brandingEnabled: true,
    })
    expect(enabled.ok).toBe(true)
    expect(enabled.snapshot).toMatchObject({
      enabled: false,
      brandingEnabled: true,
      brand: 'claude',
    })
    const cursor = await store.save({
      enabled: false,
      nickname: '',
      avatarKind: 'official',
      brand: 'cursor',
    })
    expect(cursor.ok).toBe(true)
    expect(cursor.snapshot).toMatchObject({
      enabled: false,
      brandingEnabled: true,
      brand: 'cursor',
    })
    expect(await store.save({
      enabled: false,
      nickname: '',
      avatarKind: 'official',
      brand: 'not-a-brand' as never,
    })).toMatchObject({ ok: false, error: { code: 'brand-invalid' } })
  })

  test('upgrades old skin.json without brand fields to the disabled Claude default', async () => {
    const { store, directory } = await storeInTemporaryDirectory()
    await writeFile(path.join(directory, 'skin.json'), JSON.stringify({
      version: 3,
      enabled: false,
      nickname: 'old',
      avatarKind: 'official',
      avatarFile: '',
      backgroundFile: '',
      brand: 'unknown',
    }))
    const result = await store.get()
    expect(result.ok).toBe(true)
    expect(result.snapshot).toMatchObject({
      nickname: 'old',
      brandingEnabled: false,
      brand: 'claude',
    })
  })
})
