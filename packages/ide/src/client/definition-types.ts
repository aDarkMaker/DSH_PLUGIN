export interface DefinitionTarget {
  readonly path: string
  readonly line: number
  readonly column: number
}

export interface DefinitionSearchMatch {
  readonly path: string
  readonly line: number
  readonly column: number
  readonly preview: string
}

export interface DefinitionFiles {
  listPaths(): Promise<readonly string[]>
  readText(path: string): Promise<string | null>
  searchSymbol?(name: string): Promise<readonly DefinitionSearchMatch[]>
}

export interface DefinitionSource {
  readonly path: string
  readonly text: string
  readonly position: number
}

export interface DefinitionHoverInfo {
  readonly target: DefinitionTarget
  readonly signature: string
  readonly documentation: string | null
}

export interface DefinitionCandidate {
  readonly name: string
  readonly position: number
  readonly imported: boolean
  readonly target: DefinitionTarget | null
}

export type DefinitionPointer =
  | { readonly kind: 'path'; readonly specifier: string; readonly from: number; readonly to: number }
  | { readonly kind: 'identifier'; readonly name: string; readonly qualifier: string | null; readonly from: number; readonly to: number }

export interface PathAliasRule {
  readonly pattern: string
  readonly targets: readonly string[]
}
