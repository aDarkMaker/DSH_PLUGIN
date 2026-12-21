import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dir, '..')
const ideTestDirs = readdirSync(path.join(root, 'packages'), { withFileTypes: true })
  .filter(entry => entry.isDirectory() && (entry.name === 'ide' || entry.name.startsWith('ide-')))
  .map(entry => path.join('packages', entry.name, 'test'))
  .sort()
const steps: readonly { readonly label: string; readonly args: readonly string[] }[] = [
  { label: 'IDE and extension tests', args: ['test', ...ideTestDirs] },
  { label: 'Typecheck', args: ['run', 'typecheck'] },
  { label: 'Build', args: ['run', 'build'] },
]

for (const step of steps) {
  process.stdout.write(`\n[ide:selfcheck] ${step.label}\n`)
  const result = spawnSync(process.execPath, [...step.args], { cwd: root, stdio: 'inherit' })
  if (result.error !== undefined) {
    process.stderr.write(`[ide:selfcheck] ${step.label} could not start: ${result.error.message}\n`)
    process.exit(1)
  }
  if (result.status !== 0) process.exit(result.status ?? 1)
}
