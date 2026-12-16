import path from 'node:path'
import { readdir } from 'node:fs/promises'
import { errorsOf, formatDiagnostics, createProject } from './ts-program.ts'

const root = path.resolve(import.meta.dir, '..')
const plugins = (await readdir(path.join(root, 'packages'), { withFileTypes: true }))
  .filter(entry => entry.isDirectory() && entry.name !== 'typert-protocol')
  .map(entry => path.join(root, 'packages', entry.name))
  .sort()

let failed = false
for (const dir of plugins) {
  for (const config of ['tsconfig.host.json', 'tsconfig.client.json']) {
    const project = createProject(dir, config, { noEmit: true })
    const diagnostics = errorsOf(project.program.getSemanticDiagnostics().concat(
      project.program.getSyntacticDiagnostics(),
      project.program.getOptionsDiagnostics(),
    ))
    if (diagnostics.length > 0) {
      failed = true
      console.error(formatDiagnostics(diagnostics))
    } else {
      console.log(`Typecheck: ${path.basename(dir)} / ${config}`)
    }
  }
}
if (failed) process.exit(1)
