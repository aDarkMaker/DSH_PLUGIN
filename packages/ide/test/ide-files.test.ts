import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { IdeFiles, parseTypecheckOutput } from '../src/ide-files.ts'

interface Target {
  readonly path: string
}

interface Info {
  readonly version: string
  readonly type: 'file' | 'directory' | 'other'
  readonly size?: number
}

function failure(code: string): Error & { code: string } {
  return Object.assign(new Error(code), { code })
}

async function fileVersion(target: Target): Promise<string> {
  return createHash('sha256').update(await readFile(target.path)).digest('hex')
}

function makeFs(): Record<string, unknown> {
  const info = async (target: Target): Promise<Info | undefined> => {
    try {
      const value = await stat(target.path)
      const type = value.isFile() ? 'file' : value.isDirectory() ? 'directory' : 'other'
      return {
        version: type === 'file' ? await fileVersion(target) : String(value.mtimeMs),
        type,
        size: value.size,
      }
    } catch {
      return undefined
    }
  }
  return {
    resolve: async (value: string): Promise<Target> => ({ path: path.resolve(value) }),
    processPath: (target: Target): string => target.path,
    stat: info,
    listDir: async (target: Target) => {
      const entries = await readdir(target.path, { withFileTypes: true })
      return entries.map(entry => ({
        name: entry.name,
        type: entry.isDirectory() ? 'directory' : entry.isFile() ? 'file' : 'other',
        target: { path: path.join(target.path, entry.name) },
        size: undefined,
      }))
    },
    readText: async (target: Target) => {
      const bytes = await readFile(target.path)
      if (bytes.includes(0)) throw failure('FS_NOT_TEXT')
      return bytes.toString('utf8')
    },
    writeText: async (target: Target, content: string, expected?: { kind: string; version?: string }) => {
      const existing = await info(target)
      if (expected?.kind === 'createIfAbsent' && existing !== undefined) throw failure('FS_NOT_OBSERVED')
      if (expected?.kind === 'replaceIfVersion'
        && (existing === undefined || existing.version !== expected.version)) throw failure('FS_STALE_VERSION')
      await mkdir(path.dirname(target.path), { recursive: true })
      await writeFile(target.path, content)
      return { version: await fileVersion(target), after: content }
    },
    moveFile: async (source: Target, destination: Target,
      options: { expectedSource?: { version: string }; expectedDestination?: { kind: string } }) => {
      const existing = await info(source)
      if (existing === undefined
        || (options.expectedSource !== undefined && existing.version !== options.expectedSource.version)) {
        throw failure('FS_STALE_VERSION')
      }
      if ((await info(destination)) !== undefined) throw failure('FS_NOT_OBSERVED')
      await mkdir(path.dirname(destination.path), { recursive: true })
      await rename(source.path, destination.path)
      return { sourceDeleted: true, destination: { version: await fileVersion(destination) } }
    },
    deleteFile: async (target: Target, expected?: { version: string }) => {
      const existing = await info(target)
      if (expected !== undefined && existing?.version !== expected.version) throw failure('FS_STALE_VERSION')
      await rm(target.path)
      return { before: null }
    },
  }
}

describe('IDE file operations', () => {
  let root: string
  let outside: string
  let files: IdeFiles

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'dsh-ide-root-'))
    outside = await mkdtemp(path.join(tmpdir(), 'dsh-ide-outside-'))
    await writeFile(path.join(outside, 'secret.txt'), 'outside')
    await mkdir(path.join(root, 'src'), { recursive: true })
    await writeFile(path.join(root, 'src', 'main.ts'), 'const value = 1\n')
    await mkdir(path.join(root, '.git'), { recursive: true })
    await writeFile(path.join(root, '.git', 'HEAD'), 'ref: refs/heads/main\n')
    await mkdir(path.join(root, 'node_modules', 'pkg'), { recursive: true })
    await writeFile(path.join(root, 'node_modules', 'pkg', 'index.js'), '')

    const local = { id: 'local-session' }
    const remote = { id: 'remote-session' }
    const context = {
      sessions: { get: (id: string) => id === 'local-session' ? local : id === 'remote-session' ? remote : undefined },
      workingDirectory: {
        get: () => root,
        host: (session: object) => session === remote ? { id: 'unavailable', cwd: '/remote/project' } : undefined,
      },
      fs: makeFs(),
      inject: () => undefined,
      effect: () => undefined,
    }
    files = new IdeFiles(context as never)
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
    await rm(outside, { recursive: true, force: true })
  })

  test('lists lazily, sorts directories first and hides .git', async () => {
    const result = await files.list('local-session', '', new AbortController().signal)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.map(entry => entry.name)).toEqual(['node_modules', 'src'])
    expect(result.value[0].kind).toBe('directory')
    const nested = await files.list('local-session', 'src', new AbortController().signal)
    expect(nested.ok && nested.value[0].path).toBe('src/main.ts')
  })

  test('bounds access to the session workspace', async () => {
    const bad = await files.read('local-session', '../secret.txt', new AbortController().signal)
    expect(bad.ok).toBe(false)
    if (!bad.ok) expect(bad.error.code).toBe('BAD_PATH')
    const absolute = await files.list('local-session', outside, new AbortController().signal)
    expect(absolute.ok).toBe(false)
    if (!absolute.ok) expect(absolute.error.code).toBe('BAD_PATH')
  })

  test('reads text, rejects binary files and reports sidecar metadata', async () => {
    const result = await files.read('local-session', 'src/main.ts', new AbortController().signal)
    expect(result.ok).toBe(true)
    if (!result.ok || result.value.kind !== 'text') return
    expect(result.value.content).toBe('const value = 1\n')
    expect(result.value.eol).toBe('lf')

    const binary = path.join(root, 'image.bin')
    await writeFile(binary, Buffer.from([0, 1, 2, 3]))
    const bin = await files.read('local-session', 'image.bin', new AbortController().signal)
    expect(bin.ok && bin.value.kind).toBe('binary')

    await writeFile(path.join(root, 'large.txt'), Buffer.alloc(1_048_577, 65))
    const large = await files.read('local-session', 'large.txt', new AbortController().signal)
    expect(large.ok && large.value.kind).toBe('too-large')
  })

  test('preserves CRLF and rejects stale saves unless forced', async () => {
    const created = await files.write('local-session', {
      path: 'notes/a.txt', content: 'one', version: null, eol: 'crlf',
    }, new AbortController().signal)
    expect(created.ok).toBe(true)
    if (!created.ok) return
    expect(await readFile(path.join(root, 'notes', 'a.txt'), 'utf8')).toBe('one')

    const writeCrlf = await files.write('local-session', {
      path: 'notes/a.txt', content: 'one\ntwo', version: created.value.version, eol: 'crlf',
    }, new AbortController().signal)
    expect(writeCrlf.ok).toBe(true)
    expect(await readFile(path.join(root, 'notes', 'a.txt'), 'utf8')).toBe('one\r\ntwo')
    if (!writeCrlf.ok) return

    const stale = await files.write('local-session', {
      path: 'notes/a.txt', content: 'changed', version: created.value.version, eol: 'lf',
    }, new AbortController().signal)
    expect(stale.ok).toBe(false)
    if (!stale.ok) expect(stale.error.code).toBe('STALE_VERSION')

    const forced = await files.write('local-session', {
      path: 'notes/a.txt', content: 'changed', version: created.value.version, eol: 'lf', force: true,
    }, new AbortController().signal)
    expect(forced.ok).toBe(true)
    expect(await readFile(path.join(root, 'notes', 'a.txt'), 'utf8')).toBe('changed')
  })

  test('renames and deletes files with version guards', async () => {
    const read = await files.read('local-session', 'src/main.ts', new AbortController().signal)
    expect(read.ok).toBe(true)
    if (!read.ok || read.value.kind !== 'text') return
    const moved = await files.rename('local-session', {
      from: 'src/main.ts', to: 'src/app.ts', version: read.value.version,
    }, new AbortController().signal)
    expect(moved.ok).toBe(true)
    if (!moved.ok) return
    const removed = await files.remove('local-session', { path: 'src/app.ts', version: moved.value.version }, new AbortController().signal)
    expect(removed.ok).toBe(true)
    expect((await files.list('local-session', 'src', new AbortController().signal))).toMatchObject({ ok: true, value: [] })
  })

  test('renames and deletes files without an open buffer version', async () => {
    const moved = await files.rename('local-session', { from: 'src/main.ts', to: 'src/app.ts' }, new AbortController().signal)
    expect(moved.ok).toBe(true)
    const removed = await files.remove('local-session', { path: 'src/app.ts' }, new AbortController().signal)
    expect(removed.ok).toBe(true)
    expect((await files.list('local-session', 'src', new AbortController().signal))).toMatchObject({ ok: true, value: [] })
  })

  test('creates, renames and deletes folders inside the workspace', async () => {
    const created = await files.createDirectory('local-session', { path: 'notes/archive' }, new AbortController().signal)
    expect(created).toMatchObject({ ok: true, value: { path: 'notes/archive' } })
    expect((await stat(path.join(root, 'notes', 'archive'))).isDirectory()).toBe(true)
    const duplicate = await files.createDirectory('local-session', { path: 'notes/archive' }, new AbortController().signal)
    expect(duplicate.ok).toBe(false)
    if (!duplicate.ok) expect(duplicate.error.code).toBe('ALREADY_EXISTS')

    const collision = await files.renameDirectory('local-session', { from: 'notes', to: 'src' }, new AbortController().signal)
    expect(collision.ok).toBe(false)
    if (!collision.ok) expect(collision.error.code).toBe('ALREADY_EXISTS')
    const renamed = await files.renameDirectory('local-session', { from: 'notes', to: 'notebooks' }, new AbortController().signal)
    expect(renamed).toMatchObject({ ok: true, value: { path: 'notebooks' } })
    await writeFile(path.join(root, 'notebooks', 'entry.txt'), 'kept until folder delete')

    const removed = await files.removeDirectory('local-session', { path: 'notebooks' }, new AbortController().signal)
    expect(removed).toMatchObject({ ok: true, value: { path: 'notebooks' } })
    await expect(stat(path.join(root, 'notebooks'))).rejects.toMatchObject({ code: 'ENOENT' })
    const rootDelete = await files.removeDirectory('local-session', { path: '' }, new AbortController().signal)
    expect(rootDelete.ok).toBe(false)
    if (!rootDelete.ok) expect(rootDelete.error.code).toBe('BAD_PATH')
  })

  test('copies computer files and folders into a workspace folder', async () => {
    await mkdir(path.join(outside, 'incoming', 'nested'), { recursive: true })
    await writeFile(path.join(outside, 'incoming', 'note.txt'), 'from the computer\n')
    await writeFile(path.join(outside, 'incoming', 'nested', 'deep.txt'), 'nested\n')
    await files.createDirectory('local-session', { path: 'imports' }, new AbortController().signal)
    const result = await files.importExternal('local-session', {
      paths: [path.join(outside, 'incoming', 'note.txt'), path.join(outside, 'incoming', 'nested')],
      directory: 'imports',
    }, new AbortController().signal)
    expect(result).toMatchObject({ ok: true, value: { paths: ['imports/note.txt', 'imports/nested'] } })
    expect(await readFile(path.join(root, 'imports', 'note.txt'), 'utf8')).toBe('from the computer\n')
    expect(await readFile(path.join(root, 'imports', 'nested', 'deep.txt'), 'utf8')).toBe('nested\n')
    expect(await readFile(path.join(outside, 'incoming', 'note.txt'), 'utf8')).toBe('from the computer\n')
  })

  test('rejects import conflicts and duplicate names before copying anything', async () => {
    await mkdir(path.join(outside, 'a'), { recursive: true })
    await mkdir(path.join(outside, 'b'), { recursive: true })
    await writeFile(path.join(outside, 'a', 'same.txt'), 'one\n')
    await writeFile(path.join(outside, 'b', 'same.txt'), 'two\n')
    await files.createDirectory('local-session', { path: 'imports' }, new AbortController().signal)
    await writeFile(path.join(root, 'src', 'same.txt'), 'workspace\n')
    const duplicate = await files.importExternal('local-session', {
      paths: [path.join(outside, 'a', 'same.txt'), path.join(outside, 'b', 'same.txt')],
      directory: 'imports',
    }, new AbortController().signal)
    expect(duplicate.ok).toBe(false)
    if (!duplicate.ok) expect(duplicate.error.code).toBe('ALREADY_EXISTS')
    await expect(stat(path.join(root, 'imports', 'same.txt'))).rejects.toMatchObject({ code: 'ENOENT' })

    const collision = await files.importExternal('local-session', {
      paths: [path.join(outside, 'a', 'same.txt')],
      directory: 'src',
    }, new AbortController().signal)
    expect(collision.ok).toBe(false)
    if (!collision.ok) expect(collision.error.code).toBe('ALREADY_EXISTS')
    expect(await readFile(path.join(root, 'src', 'same.txt'), 'utf8')).toBe('workspace\n')
    expect(await readFile(path.join(root, 'src', 'main.ts'), 'utf8')).toBe('const value = 1\n')
  })

  test('rejects invalid, nested and missing import destinations', async () => {
    const relative = await files.importExternal('local-session', { paths: ['outside.txt'], directory: '' }, new AbortController().signal)
    expect(relative.ok).toBe(false)
    if (!relative.ok) expect(relative.error.code).toBe('BAD_PATH')
    const self = await files.importExternal('local-session', { paths: [path.join(root, 'src')], directory: 'src' }, new AbortController().signal)
    expect(self.ok).toBe(false)
    if (!self.ok) expect(self.error.code).toBe('BAD_PATH')
    const missing = await files.importExternal('local-session', { paths: [path.join(outside, 'secret.txt')], directory: 'missing' }, new AbortController().signal)
    expect(missing.ok).toBe(false)
    if (!missing.ok) expect(missing.error.code).toBe('NOT_FOUND')
  })

  test('does not fall back to local paths when a remote host is unavailable', async () => {
    const result = await files.target('remote-session')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.code).toBe('HOST_UNAVAILABLE')
  })

  test('indexes files without descending into .git or node_modules', async () => {
    await mkdir(path.join(root, 'dist'), { recursive: true })
    await writeFile(path.join(root, 'dist', 'bundle.js'), '')
    const result = await files.files('local-session', new AbortController().signal)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value.paths).toEqual(['src/main.ts'])
    expect(result.value.truncated).toBe(false)
  })

  test('searches workspace text with literal, case and regex modes', async () => {
    await writeFile(path.join(root, 'src', 'other.ts'), 'const Value = 2\nconst value = 3\n')
    const literal = await files.search('local-session', { query: 'value', caseSensitive: true }, new AbortController().signal)
    expect(literal.ok).toBe(true)
    if (literal.ok) {
      expect(literal.value.matches.map(match => `${match.path}:${match.line}`)).toEqual(['src/main.ts:1', 'src/other.ts:2'])
      expect(literal.value.matches[0]?.ranges).toEqual([{ start: 6, end: 11 }])
    }
    const regex = await files.search('local-session', { query: 'value\\s*=\\s*[23]', regex: true }, new AbortController().signal)
    expect(regex.ok).toBe(true)
    if (regex.ok) expect(regex.value.matches.length).toBeGreaterThanOrEqual(2)
    const invalid = await files.search('local-session', { query: '[', regex: true }, new AbortController().signal)
    expect(invalid.ok).toBe(false)
    if (!invalid.ok) expect(invalid.error.message).toContain('Invalid regular expression')
  })

  test('honors whole-word search and returns truncated results at the requested limit', async () => {
    await writeFile(path.join(root, 'src', 'other.ts'), 'const value = 2\nconst other = 3\n')
    const whole = await files.search('local-session', { query: 'val', wholeWord: true }, new AbortController().signal)
    expect(whole).toMatchObject({ ok: true, value: { matches: [], truncated: false } })
    const limited = await files.search('local-session', { query: 'const', limit: 1 }, new AbortController().signal)
    expect(limited.ok).toBe(true)
    if (limited.ok) {
      expect(limited.value.matches).toHaveLength(1)
      expect(limited.value.truncated).toBe(true)
    }
  })

  test('reports an aborted workspace search instead of returning partial results', async () => {
    const controller = new AbortController()
    controller.abort()
    const result = await files.search('local-session', { query: 'const' }, controller.signal)
    expect(result).toMatchObject({ ok: false, error: { code: 'ABORTED' } })
  })

  test('serves bounded image previews and rejects unsupported assets', async () => {
    await writeFile(path.join(root, 'icon.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]))
    const asset = await files.asset('local-session', 'icon.png', new AbortController().signal)
    expect(asset).toMatchObject({ ok: true, value: { mime: 'image/png', size: 4 } })
    const unsupported = await files.asset('local-session', 'src/main.ts', new AbortController().signal)
    expect(unsupported.ok).toBe(false)
    const outside = await files.asset('local-session', '../outside/secret.txt', new AbortController().signal)
    expect(outside).toMatchObject({ ok: false, error: { code: 'BAD_PATH' } })
  })

  test('reports environment manifests and keeps TypeScript checks unavailable without a local toolchain', async () => {
    await writeFile(path.join(root, 'package.json'), JSON.stringify({
      dependencies: { react: '^19.0.0', vite: '^7.0.0' },
      packageManager: 'bun@1.3.14',
    }))
    const environment = await files.environment('local-session', new AbortController().signal)
    expect(environment.ok).toBe(true)
    if (environment.ok) {
      expect(environment.value.gitBranch).toBe('main')
      expect(environment.value.frameworks.map(item => item.id)).toEqual(['react', 'vite'])
      expect(environment.value.packageManager?.name).toBe('bun')
    }
    const check = await files.typecheck('local-session', new AbortController().signal)
    expect(check).toMatchObject({ ok: true, value: { state: 'unavailable' } })
  })

  test('parses TypeScript diagnostics, including Windows absolute paths', () => {
    const parsed = parseTypecheckOutput([
      "src/main.ts(4,2): error TS2322: Type 'number' is not assignable to type 'string'.",
      "C:\\work\\shop\\src\\app.ts(9,11): warning TS6133: 'name' is declared but never read.",
    ].join('\n'), 'C:\\work\\shop')
    expect(parsed.errors).toBe(1)
    expect(parsed.warnings).toBe(1)
    expect(parsed.diagnostics[1]).toMatchObject({ path: 'src/app.ts', line: 9, column: 11, code: 'TS6133' })
  })

  test('runs the local TypeScript compiler script without a shell and parses its diagnostics', async () => {
    await mkdir(path.join(root, 'node_modules', 'typescript', 'lib'), { recursive: true })
    await writeFile(path.join(root, 'tsconfig.json'), '{}')
    await writeFile(path.join(root, 'node_modules', 'typescript', 'lib', 'tsc.js'), [
      "console.log(\"src/main.ts(1,7): error TS2322: Type 'number' is not assignable to type 'string'.\")",
      'process.exitCode = 1',
    ].join('\n'))
    const check = await files.typecheck('local-session', new AbortController().signal)
    expect(check.ok).toBe(true)
    if (!check.ok) return
    expect(check.value.state).toBe('errors')
    expect(check.value.errors).toBe(1)
    expect(check.value.diagnostics[0]).toMatchObject({ path: 'src/main.ts', line: 1, column: 7, code: 'TS2322' })
  })

})
