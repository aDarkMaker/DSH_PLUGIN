import { performance } from 'node:perf_hooks'
import { orderQuickFiles, scoreFile } from '../packages/ide/src/client/file-search.ts'
import { functionScopeAtLine } from '../packages/ide-function-scope-line/src/client/function-scope.ts'

function measure(name: string, iterations: number, run: () => void): void {
  const started = performance.now()
  for (let index = 0; index < iterations; index += 1) run()
  const elapsed = performance.now() - started
  process.stdout.write(`[ide:bench] ${name}: ${elapsed.toFixed(2)}ms total, ${(elapsed / iterations).toFixed(3)}ms/op\n`)
}

const files = Array.from({ length: 5000 }, (_, index) => `packages/module-${index % 40}/src/feature-${index}.ts`)
const query = 'fts412'
measure('Quick Open score 5000 paths', 30, () => {
  files.map(path => scoreFile(path, query)).filter(score => score !== null)
})
measure('Quick Open recent ordering', 5000, () => { orderQuickFiles(files, ['packages/module-1/src/feature-1.ts']) })

const source = [
  'export function handler(value: number) {',
  ...Array.from({ length: 2400 }, (_, index) => `  const value${index} = ${index}`),
  '}',
].join('\n')
measure('Function scope scan 2400 lines', 100, () => { functionScopeAtLine(source, 0, 'ts') })
