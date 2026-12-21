import path from 'node:path'
import { readdir, readFile, rm, writeFile, mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { WorkspaceTypertGenerator, writePackageArtifacts } from '@deepseek-ai/dsh-typert-generator'
import { compileProject, createProject, errorsOf, formatDiagnostics } from './ts-program.ts'

const root = path.resolve(import.meta.dir, '..')
const packagesDir = path.join(root, 'packages')
const pluginDirs = await discoverPackages()

async function discoverPackages(): Promise<string[]> {
  const entries = await readdir(packagesDir, { withFileTypes: true })
  const dirs: string[] = []
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name === 'typert-protocol') continue
    const dir = path.join(packagesDir, entry.name)
    const manifest = JSON.parse(await readFile(path.join(dir, 'package.json'), 'utf8')) as { dsh?: unknown }
    if (manifest.dsh !== undefined) dirs.push(dir)
  }
  return dirs.sort()
}

function fail(message: string): never {
  console.error(message)
  process.exit(1)
}

async function main(): Promise<void> {
  const started = performance.now()
  for (const dir of pluginDirs) await rm(path.join(dir, 'lib'), { recursive: true, force: true })

  const generator = new WorkspaceTypertGenerator(root, { checkDiagnostics: true })
  const artifacts = generator.generateContributors(['host'])
  for (const artifact of artifacts) writePackageArtifacts(artifact.packageRoot, [artifact])
  console.log(`Typert: generated ${artifacts.length} host artifact(s)`)

  for (const dir of pluginDirs) {
    const project = createProject(dir, 'tsconfig.host.json', { composite: false, incremental: false })
    const diagnostics = errorsOf(compileProject(project))
    if (diagnostics.length > 0) fail(formatDiagnostics(diagnostics))
    console.log(`Host: ${path.basename(dir)}`)
  }

  for (const dir of pluginDirs) await buildClient(dir)
  console.log(`Built in ${Math.round(performance.now() - started)} ms`)
}

async function buildClient(dir: string): Promise<void> {
  const manifest = JSON.parse(await readFile(path.join(dir, 'package.json'), 'utf8')) as { name: string }
  const entry = path.join(dir, 'src/client/index.tsx')
  const outdir = await mkdtemp(path.join(tmpdir(), 'dsh-plugin-client-'))
  try {
    const result = await Bun.build({
      entrypoints: [entry],
      outdir,
      naming: 'client-body.js',
      format: 'cjs',
      target: 'browser',
      platform: 'browser',
      splitting: false,
      sourcemap: 'none',
      minify: process.env.DSH_PLUGIN_DEBUG === '1' ? false : true,
      external: ['react', 'react/jsx-runtime'],
      loader: { '.css': 'text', '.svg': 'text' },
      define: {
        'process.env.NODE_ENV': JSON.stringify('production'),
        'import.meta.env.MODE': JSON.stringify('production'),
        'import.meta.env': JSON.stringify({ MODE: 'production' }),
      },
    })
    if (!result.success) {
      for (const log of result.logs) console.error(log)
      fail(`Client build failed: ${manifest.name}`)
    }
    const body = (await readFile(path.join(outdir, 'client-body.js'), 'utf8')).replace(/^[ \t]+$/gm, '')
    const wrapped = [
      `window.__ModuleLoader__.load({id:${JSON.stringify(manifest.name)},factory:(require)=>{`,
      'var module={exports:{}};var exports=module.exports;',
      body,
      'return module.exports;',
      '}});',
      '',
    ].join('\n')
    await writeFile(path.join(dir, 'lib/client.js'), wrapped)
    console.log(`Client: ${path.basename(dir)} (${Math.round(wrapped.length / 1024)} KiB)`)
  } finally {
    await rm(outdir, { recursive: true, force: true })
  }
}

await main()
