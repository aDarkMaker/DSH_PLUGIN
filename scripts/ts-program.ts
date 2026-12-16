import ts from 'typescript'
import path from 'node:path'

export interface TsProject {
  readonly dir: string
  readonly configPath: string
  readonly parsed: ts.ParsedCommandLine
  readonly program: ts.Program
}

export function createProject(dir: string, configName: string, options: ts.CompilerOptions = {}): TsProject {
  const configPath = path.join(dir, configName)
  const config = ts.readConfigFile(configPath, ts.sys.readFile)
  if (config.error !== undefined) throw new Error(formatDiagnostics([config.error]))
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, dir, options, configPath)
  if (parsed.errors.length > 0) throw new Error(formatDiagnostics(parsed.errors))
  const program = ts.createProgram({
    rootNames: parsed.fileNames,
    options: { ...parsed.options, ...options },
  })
  return { dir, configPath, parsed, program }
}

export function compileProject(project: TsProject): readonly ts.Diagnostic[] {
  const result = project.program.emit()
  return ts.getPreEmitDiagnostics(project.program).concat(result.diagnostics)
}

export function formatDiagnostics(diagnostics: readonly ts.Diagnostic[]): string {
  const host = {
    getCanonicalFileName: (fileName: string) => fileName,
    getCurrentDirectory: () => process.cwd(),
    getNewLine: () => '\n',
  }
  return ts.formatDiagnosticsWithColorAndContext(diagnostics, host)
}

export function errorsOf(diagnostics: readonly ts.Diagnostic[]): readonly ts.Diagnostic[] {
  return diagnostics.filter(diagnostic => diagnostic.category === ts.DiagnosticCategory.Error)
}
