import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { DEFAULT_SKIN_BRAND, isSkinBrand, type SaveSkinRequest, type SkinAvatarKind, type SkinBrand, type SkinErrorCode, type SkinResult, type SkinSnapshot } from './types.ts'

const MAX_NICKNAME_GRAPHEMES = 32
const MAX_AVATAR_BYTES = 512 * 1024
const MAX_AVATAR_DATA_URL_LENGTH = 720_000
const MAX_BACKGROUND_BYTES = 2 * 1024 * 1024
const MAX_BACKGROUND_DATA_URL_LENGTH = 2_750_000
const STATE_VERSION = 4
const AVATAR_FILE = /^avatar-[A-Za-z0-9-]+\.(?:png|jpg|webp)$/u
const BACKGROUND_FILE = /^background-[A-Za-z0-9-]+\.(?:png|jpg|webp)$/u
const DATA_URL = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/u
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u
const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' })

interface StoredSkin {
  readonly version: number
  readonly enabled: boolean
  readonly brandingEnabled: boolean
  readonly brand: SkinBrand
  readonly nickname: string
  readonly avatarKind: SkinAvatarKind
  readonly avatarFile: string
  readonly backgroundFile: string
}

interface DecodedImage {
  readonly bytes: Buffer
  readonly extension: 'png' | 'jpg' | 'webp'
}

const DEFAULT_STORED: StoredSkin = {
  version: STATE_VERSION,
  enabled: false,
  brandingEnabled: false,
  brand: DEFAULT_SKIN_BRAND,
  nickname: '',
  avatarKind: 'official',
  avatarFile: '',
  backgroundFile: '',
}

function failure(code: SkinErrorCode, message: string): SkinResult {
  return { ok: false, error: { code, message } }
}

function errorCode(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'code' in error && typeof (error as { code?: unknown }).code === 'string'
    ? (error as { code: string }).code
    : undefined
}

function normalizeNickname(input: string): { readonly ok: true; readonly value: string } | { readonly ok: false; readonly code: 'nickname-invalid' | 'nickname-too-long' } {
  if (CONTROL_CHARACTERS.test(input)) return { ok: false, code: 'nickname-invalid' }
  const value = input.trim().normalize('NFC')
  if (CONTROL_CHARACTERS.test(value)) return { ok: false, code: 'nickname-invalid' }
  let count = 0
  for (const _ of graphemes.segment(value)) {
    count += 1
    if (count > MAX_NICKNAME_GRAPHEMES) return { ok: false, code: 'nickname-too-long' }
  }
  return { ok: true, value }
}

function sanitizeStored(value: unknown): StoredSkin {
  if (typeof value !== 'object' || value === null) return DEFAULT_STORED
  const candidate = value as Record<string, unknown>
  const enabled = candidate.enabled === true
  const normalized = typeof candidate.nickname === 'string' ? normalizeNickname(candidate.nickname) : undefined
  const nickname = normalized?.ok === true ? normalized.value : ''
  const storedKind = candidate.avatarKind
  const avatarKind: SkinAvatarKind = storedKind === 'custom' ? 'custom' : 'official'
  const brandingEnabled = candidate.brandingEnabled === true
  const brand = isSkinBrand(candidate.brand) ? candidate.brand : DEFAULT_SKIN_BRAND
  const avatarFile = typeof candidate.avatarFile === 'string' && AVATAR_FILE.test(candidate.avatarFile) ? candidate.avatarFile : ''
  const backgroundFile = typeof candidate.backgroundFile === 'string' && BACKGROUND_FILE.test(candidate.backgroundFile) ? candidate.backgroundFile : ''
  return {
    version: STATE_VERSION,
    enabled,
    brandingEnabled,
    brand,
    nickname,
    avatarKind,
    avatarFile,
    backgroundFile,
  }
}

function matchesMagic(bytes: Buffer, mime: string): boolean {
  if (mime === 'image/png') {
    return bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  }
  if (mime === 'image/jpeg') {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
  }
  return bytes.length >= 12 && bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP'
}

function decodeImageDataUrl(dataUrl: string, maxBytes: number, maxDataUrlLength: number): { readonly ok: true; readonly image: DecodedImage } | { readonly ok: false; readonly code: 'image-too-large' | 'image-invalid' } {
  if (dataUrl.length > maxDataUrlLength) return { ok: false, code: 'image-too-large' }
  const match = DATA_URL.exec(dataUrl)
  if (match === null) return { ok: false, code: 'image-invalid' }
  const [, mime, encoded] = match
  if (mime === undefined || encoded === undefined || encoded.length % 4 !== 0) return { ok: false, code: 'image-invalid' }
  const bytes = Buffer.from(encoded, 'base64')
  if (bytes.length === 0) return { ok: false, code: 'image-invalid' }
  if (bytes.length > maxBytes) return { ok: false, code: 'image-too-large' }
  if (bytes.toString('base64') !== encoded || !matchesMagic(bytes, mime)) return { ok: false, code: 'image-invalid' }
  const extension = mime === 'image/png' ? 'png' : mime === 'image/jpeg' ? 'jpg' : 'webp'
  return { ok: true, image: { bytes, extension } }
}

export class ProfileSkinStore {
  private readonly stateFile: string
  private readonly directory: string
  private queue: Promise<void> = Promise.resolve()

  constructor(directory: string) {
    this.directory = path.resolve(directory)
    this.stateFile = path.join(this.directory, 'skin.json')
  }

  get(): Promise<SkinResult> {
    return this.serial(async () => {
      try {
        return { ok: true, snapshot: await this.readSnapshot() }
      } catch (error) {
        return failure('storage-failed', this.storageMessage(error))
      }
    })
  }

  save(request: SaveSkinRequest): Promise<SkinResult> {
    return this.serial(async () => {
      try {
        return await this.saveImpl(request)
      } catch (error) {
        return failure('storage-failed', this.storageMessage(error))
      }
    })
  }

  reset(): Promise<SkinResult> {
    return this.serial(async () => {
      try {
        const previous = await this.readStored()
        await this.writeState(DEFAULT_STORED)
        for (const fileName of [previous.avatarFile, previous.backgroundFile]) {
          if (fileName !== '') await rm(path.join(this.directory, fileName), { force: true }).catch(() => undefined)
        }
        return { ok: true, snapshot: await this.readSnapshot() }
      } catch (error) {
        return failure('storage-failed', this.storageMessage(error))
      }
    })
  }

  private serial<T>(work: () => Promise<T>): Promise<T> {
    const result = this.queue.then(work, work)
    this.queue = result.then(() => undefined, () => undefined)
    return result
  }

  private storageMessage(error: unknown): string {
    const code = errorCode(error)
    return code === undefined ? 'Profile skin storage is unavailable.' : `Profile skin storage failed (${code}).`
  }

  private async ensureDirectory(): Promise<void> {
    await mkdir(this.directory, { recursive: true, mode: 0o700 })
  }

  private async readStored(): Promise<StoredSkin> {
    let text: string
    try {
      text = await readFile(this.stateFile, 'utf8')
    } catch (error) {
      if (errorCode(error) === 'ENOENT') return DEFAULT_STORED
      throw error
    }
    try {
      return sanitizeStored(JSON.parse(text))
    } catch {
      return DEFAULT_STORED
    }
  }

  private async writeState(state: StoredSkin): Promise<void> {
    await this.ensureDirectory()
    const temporary = path.join(this.directory, `.skin-${randomUUID()}.tmp`)
    try {
      await writeFile(temporary, `${JSON.stringify(state, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
      await rename(temporary, this.stateFile)
    } catch (error) {
      await rm(temporary, { force: true }).catch(() => undefined)
      throw error
    }
  }

  private async existingImageFile(fileName: string): Promise<string | undefined> {
    if (fileName === '') return undefined
    try {
      await readFile(path.join(this.directory, fileName))
      return fileName
    } catch (error) {
      if (errorCode(error) === 'ENOENT') return undefined
      throw error
    }
  }

  private async readImageFile(dataFile: string): Promise<{ readonly dataUrl: string; readonly file: string } | undefined> {
    try {
      const bytes = await readFile(path.join(this.directory, dataFile))
      const extension = path.extname(dataFile)
      const mime = extension === '.png' ? 'image/png' : extension === '.jpg' ? 'image/jpeg' : 'image/webp'
      return { dataUrl: `data:${mime};base64,${bytes.toString('base64')}`, file: dataFile }
    } catch (error) {
      if (errorCode(error) === 'ENOENT') return undefined
      throw error
    }
  }

  private async snapshotOf(state: StoredSkin): Promise<SkinSnapshot> {
    const avatar = state.avatarFile === '' ? undefined : await this.readImageFile(state.avatarFile)
    const background = state.backgroundFile === '' ? undefined : await this.readImageFile(state.backgroundFile)
    let avatarKind = state.avatarKind
    if (avatarKind === 'custom' && avatar === undefined) {
      avatarKind = 'official'
    }
    const enabled = state.enabled && (state.nickname !== '' || avatarKind !== 'official' || background !== undefined)
    return {
      enabled,
      brandingEnabled: state.brandingEnabled,
      brand: state.brand,
      nickname: state.nickname,
      avatarKind,
      avatarRevision: avatar?.file ?? '',
      customAvatarDataUrl: avatar?.dataUrl ?? '',
      backgroundRevision: background?.file ?? '',
      customBackgroundDataUrl: background?.dataUrl ?? '',
    }
  }

  private async readSnapshot(): Promise<SkinSnapshot> {
    return this.snapshotOf(await this.readStored())
  }

  private async saveImpl(request: SaveSkinRequest): Promise<SkinResult> {
    const normalized = normalizeNickname(request.nickname)
    if (!normalized.ok) {
      return normalized.code === 'nickname-too-long'
        ? failure('nickname-too-long', `Use at most ${MAX_NICKNAME_GRAPHEMES} characters for the nickname.`)
        : failure('nickname-invalid', 'The nickname contains control characters.')
    }
    const kind = request.avatarKind
    if (kind !== 'official' && kind !== 'custom') return failure('avatar-kind-invalid', 'Choose the account avatar or a local image.')
    if (request.brand !== undefined && !isSkinBrand(request.brand)) return failure('brand-invalid', 'Choose a supported brand.')
    const previous = await this.readStored()
    const brandingEnabled = request.brandingEnabled === undefined ? previous.brandingEnabled : request.brandingEnabled === true
    const brand = request.brand ?? previous.brand
    const existingFile = await this.existingImageFile(previous.avatarFile)
    const existingBackground = await this.existingImageFile(previous.backgroundFile)
    let newAvatar: { readonly file: string; readonly temporary: string } | undefined
    let newBackground: { readonly file: string; readonly temporary: string } | undefined
    let uploaded: DecodedImage | undefined
    let uploadedBackground: DecodedImage | undefined
    if (request.customAvatarDataUrl !== undefined && request.customAvatarDataUrl !== '') {
      const decoded = decodeImageDataUrl(request.customAvatarDataUrl, MAX_AVATAR_BYTES, MAX_AVATAR_DATA_URL_LENGTH)
      if (!decoded.ok) {
        return decoded.code === 'image-too-large'
          ? failure('image-too-large', `The avatar image must be at most ${MAX_AVATAR_BYTES / 1024} KiB after resizing.`)
          : failure('image-invalid', 'The avatar must be a valid PNG, JPEG, or WebP image.')
      }
      uploaded = decoded.image
    }
    if (request.removeBackground !== true && request.customBackgroundDataUrl !== undefined && request.customBackgroundDataUrl !== '') {
      const decoded = decodeImageDataUrl(request.customBackgroundDataUrl, MAX_BACKGROUND_BYTES, MAX_BACKGROUND_DATA_URL_LENGTH)
      if (!decoded.ok) {
        return decoded.code === 'image-too-large'
          ? failure('background-too-large', `The background image must be at most ${MAX_BACKGROUND_BYTES / 1024} KiB after resizing.`)
          : failure('background-invalid', 'The background must be a valid PNG, JPEG, or WebP image.')
      }
      uploadedBackground = decoded.image
    }
    if (kind === 'custom' && uploaded === undefined && existingFile === undefined) {
      return failure('avatar-required', 'Choose a PNG, JPEG, or WebP image for the custom avatar.')
    }
    const willHaveBackground = request.removeBackground !== true
      && (uploadedBackground !== undefined || existingBackground !== undefined)
    if (request.enabled && normalized.value === '' && kind === 'official' && !willHaveBackground) {
      return failure('nothing-customized', 'Set a nickname, choose an avatar, or choose a background before enabling the custom appearance.')
    }
    try {
      if (uploaded !== undefined) newAvatar = await this.writeImageFile('avatar', uploaded)
      if (uploadedBackground !== undefined) newBackground = await this.writeImageFile('background', uploadedBackground)
    } catch (error) {
      if (newAvatar !== undefined) await rm(path.join(this.directory, newAvatar.file), { force: true }).catch(() => undefined)
      throw error
    }
    const avatarFile = newAvatar?.file ?? existingFile ?? ''
    const nextBackgroundFile = request.removeBackground === true
      ? ''
      : newBackground?.file ?? existingBackground ?? ''
    const next: StoredSkin = {
      version: STATE_VERSION,
      enabled: request.enabled,
      brandingEnabled,
      brand,
      nickname: normalized.value,
      avatarKind: kind,
      avatarFile,
      backgroundFile: nextBackgroundFile,
    }
    try {
      await this.writeState(next)
    } catch (error) {
      if (newAvatar !== undefined) await rm(newAvatar.temporary, { force: true }).catch(() => undefined)
      if (newBackground !== undefined) await rm(newBackground.temporary, { force: true }).catch(() => undefined)
      throw error
    }
    for (const fileName of [previous.avatarFile, previous.backgroundFile]) {
      if (fileName !== '' && fileName !== avatarFile && fileName !== nextBackgroundFile) {
        await rm(path.join(this.directory, fileName), { force: true }).catch(() => undefined)
      }
    }
    return { ok: true, snapshot: await this.snapshotOf(next) }
  }

  private async writeImageFile(prefix: 'avatar' | 'background', image: DecodedImage): Promise<{ readonly file: string; readonly temporary: string }> {
    await this.ensureDirectory()
    const fileName = `${prefix}-${randomUUID()}.${image.extension}`
    const temporary = path.join(this.directory, `.${fileName}.tmp`)
    const finalPath = path.join(this.directory, fileName)
    try {
      await writeFile(temporary, image.bytes, { mode: 0o600 })
      await rename(temporary, finalPath)
    } catch (error) {
      await rm(temporary, { force: true }).catch(() => undefined)
      throw error
    }
    return { file: fileName, temporary: finalPath }
  }
}
