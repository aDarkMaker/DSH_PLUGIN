import type { ReactElement } from 'react'
import type { IdeTypecheckResult } from '../types.ts'

export function ProblemsPanel({ problems, t, onOpenDiagnostic }: {
  readonly problems: IdeTypecheckResult | null
  readonly t: (key: string) => string
  readonly onOpenDiagnostic: (path: string, line: number, column: number) => void
}): ReactElement {
  return (
    <div className="gps-ide-problems gps-ide-panelPane">
      {problems === null && <div className="gps-ide-panelEmpty">{t('typecheckNotRun')}</div>}
      {problems !== null && problems.state === 'ok' && <div className="gps-ide-panelEmpty">{t('noProblems')}</div>}
      {problems !== null && problems.state !== 'ok' && problems.diagnostics.length === 0 && (
        <div className="gps-ide-panelEmpty">{problems.message ?? t('typecheckUnavailable')}</div>
      )}
      {problems !== null && problems.diagnostics.length > 0 && (
        <div className="gps-ide-problemList">
          {problems.diagnostics.map((diagnostic, index) => (
            <button
              key={`${diagnostic.path}:${diagnostic.line}:${diagnostic.column}:${index}`}
              type="button"
              className="gps-ide-problemRow"
              onClick={() => onOpenDiagnostic(diagnostic.path, diagnostic.line, diagnostic.column)}
            >
              <span className="gps-ide-problemLocation">{diagnostic.path}:{diagnostic.line}:{diagnostic.column}</span>
              <span className="gps-ide-problemMessage">{diagnostic.code} · {diagnostic.message}</span>
            </button>
          ))}
          {problems.errors > problems.diagnostics.length && (
            <div className="gps-ide-panelEmpty">+{problems.errors - problems.diagnostics.length}</div>
          )}
        </div>
      )}
    </div>
  )
}
