import type {
  IdeAsset, IdeDeleteRequest, IdeEntry, IdeEnvironment, IdeFileList, IdeFolderPickOutcome, IdeImportExternalOutcome,
  IdeImportExternalRequest, IdePathOutcome, IdePathRequest, IdePortInfo, IdeReadResult,
  IdeRenameDirectoryRequest, IdeRenameRequest, IdeResult, IdeSearchRequest, IdeSearchResult, IdeTarget, IdeTypecheckResult, IdeWriteOutcome,
  IdeWriteRequest, IdeWindowOutcome,
} from '../types.ts'

export interface RemoteResult<T> {
  readonly ok: boolean
  readonly value?: T
  readonly error?: unknown
}

export interface IdeTransportRemote {
  ideTarget(sessionId: string): Promise<RemoteResult<IdeResult<IdeTarget>>>
  ideList(sessionId: string, path: string, signal?: AbortSignal): Promise<RemoteResult<IdeResult<readonly IdeEntry[]>>>
  ideRead(sessionId: string, path: string, signal?: AbortSignal): Promise<RemoteResult<IdeResult<IdeReadResult>>>
  ideWrite(sessionId: string, request: IdeWriteRequest, signal?: AbortSignal): Promise<RemoteResult<IdeResult<IdeWriteOutcome>>>
  ideRename(sessionId: string, request: IdeRenameRequest, signal?: AbortSignal): Promise<RemoteResult<IdeResult<IdeWriteOutcome>>>
  ideRemove(sessionId: string, request: IdeDeleteRequest, signal?: AbortSignal): Promise<RemoteResult<IdeResult<{ readonly path: string }>>>
  ideCreateDirectory(sessionId: string, request: IdePathRequest, signal?: AbortSignal): Promise<RemoteResult<IdeResult<IdePathOutcome>>>
  ideRenameDirectory(sessionId: string, request: IdeRenameDirectoryRequest, signal?: AbortSignal): Promise<RemoteResult<IdeResult<IdePathOutcome>>>
  ideRemoveDirectory(sessionId: string, request: IdePathRequest, signal?: AbortSignal): Promise<RemoteResult<IdeResult<IdePathOutcome>>>
  ideReveal(sessionId: string, request: IdePathRequest, signal?: AbortSignal): Promise<RemoteResult<IdeResult<IdePathOutcome>>>
  idePorts(sessionId: string, signal?: AbortSignal): Promise<RemoteResult<IdeResult<readonly IdePortInfo[]>>>
  ideFiles(sessionId: string, signal?: AbortSignal): Promise<RemoteResult<IdeResult<IdeFileList>>>
  ideSearch(sessionId: string, request: IdeSearchRequest, signal?: AbortSignal): Promise<RemoteResult<IdeResult<IdeSearchResult>>>
  ideAsset(sessionId: string, path: string, signal?: AbortSignal): Promise<RemoteResult<IdeResult<IdeAsset>>>
  ideEnvironment(sessionId: string, signal?: AbortSignal): Promise<RemoteResult<IdeResult<IdeEnvironment>>>
  ideTypecheck(sessionId: string, signal?: AbortSignal): Promise<RemoteResult<IdeResult<IdeTypecheckResult>>>
  ideOpenWindow(sessionId: string): Promise<RemoteResult<IdeResult<IdeWindowOutcome>>>
  idePickFolder(sessionId: string): Promise<RemoteResult<IdeResult<IdeFolderPickOutcome>>>
  ideImportExternal(sessionId: string, request: IdeImportExternalRequest, signal?: AbortSignal): Promise<RemoteResult<IdeResult<IdeImportExternalOutcome>>>
}

export interface CodeIdeRemote {
  target(sessionId: string): Promise<IdeResult<IdeTarget>>
  list(sessionId: string, path: string, signal: AbortSignal): Promise<IdeResult<readonly IdeEntry[]>>
  read(sessionId: string, path: string, signal: AbortSignal): Promise<IdeResult<IdeReadResult>>
  write(sessionId: string, request: IdeWriteRequest, signal: AbortSignal): Promise<IdeResult<IdeWriteOutcome>>
  rename(sessionId: string, request: IdeRenameRequest, signal: AbortSignal): Promise<IdeResult<IdeWriteOutcome>>
  remove(sessionId: string, request: IdeDeleteRequest, signal: AbortSignal): Promise<IdeResult<{ readonly path: string }>>
  createDirectory(sessionId: string, request: IdePathRequest, signal: AbortSignal): Promise<IdeResult<IdePathOutcome>>
  renameDirectory(sessionId: string, request: IdeRenameDirectoryRequest, signal: AbortSignal): Promise<IdeResult<IdePathOutcome>>
  removeDirectory(sessionId: string, request: IdePathRequest, signal: AbortSignal): Promise<IdeResult<IdePathOutcome>>
  reveal(sessionId: string, request: IdePathRequest, signal: AbortSignal): Promise<IdeResult<IdePathOutcome>>
  ports(sessionId: string, signal: AbortSignal): Promise<IdeResult<readonly IdePortInfo[]>>
  filesOf(sessionId: string, signal: AbortSignal): Promise<IdeResult<IdeFileList>>
  search(sessionId: string, request: IdeSearchRequest, signal: AbortSignal): Promise<IdeResult<IdeSearchResult>>
  asset(sessionId: string, path: string, signal: AbortSignal): Promise<IdeResult<IdeAsset>>
  environment(sessionId: string, signal: AbortSignal): Promise<IdeResult<IdeEnvironment>>
  typecheck(sessionId: string, signal: AbortSignal): Promise<IdeResult<IdeTypecheckResult>>
  openWindow(sessionId: string): Promise<IdeResult<IdeWindowOutcome>>
  pickFolder(sessionId: string): Promise<IdeResult<IdeFolderPickOutcome>>
  importExternal(sessionId: string, request: IdeImportExternalRequest, signal: AbortSignal): Promise<IdeResult<IdeImportExternalOutcome>>
}

function transportError(error: unknown): string {
  if (error instanceof Error && error.message !== '') return error.message
  if (typeof error === 'string' && error !== '') return error
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = (error as { readonly message?: unknown }).message
    if (typeof message === 'string' && message !== '') return message
  }
  return 'IDE 通道不可用'
}

function failed<T>(error: unknown): IdeResult<T> {
  return { ok: false, error: { code: 'IO_ERROR', message: transportError(error) } }
}

async function unwrap<T>(operation: Promise<RemoteResult<IdeResult<T>>>): Promise<IdeResult<T>> {
  try {
    const outer = await operation
    if (!outer.ok || outer.value === undefined) return failed(outer.error)
    return outer.value
  } catch (error) {
    return failed(error)
  }
}

export function createCodeIdeApi(remote: IdeTransportRemote): CodeIdeRemote {
  return {
    target: sessionId => unwrap(remote.ideTarget(sessionId)),
    list: (sessionId, path, signal) => unwrap(remote.ideList(sessionId, path, signal)),
    read: (sessionId, path, signal) => unwrap(remote.ideRead(sessionId, path, signal)),
    write: (sessionId, request, signal) => unwrap(remote.ideWrite(sessionId, request, signal)),
    rename: (sessionId, request, signal) => unwrap(remote.ideRename(sessionId, request, signal)),
    remove: (sessionId, request, signal) => unwrap(remote.ideRemove(sessionId, request, signal)),
    createDirectory: (sessionId, request, signal) => unwrap(remote.ideCreateDirectory(sessionId, request, signal)),
    renameDirectory: (sessionId, request, signal) => unwrap(remote.ideRenameDirectory(sessionId, request, signal)),
    removeDirectory: (sessionId, request, signal) => unwrap(remote.ideRemoveDirectory(sessionId, request, signal)),
    reveal: (sessionId, request, signal) => unwrap(remote.ideReveal(sessionId, request, signal)),
    ports: (sessionId, signal) => unwrap(remote.idePorts(sessionId, signal)),
    filesOf: (sessionId, signal) => unwrap(remote.ideFiles(sessionId, signal)),
    search: (sessionId, request, signal) => unwrap(remote.ideSearch(sessionId, request, signal)),
    asset: (sessionId, path, signal) => unwrap(remote.ideAsset(sessionId, path, signal)),
    environment: (sessionId, signal) => unwrap(remote.ideEnvironment(sessionId, signal)),
    typecheck: (sessionId, signal) => unwrap(remote.ideTypecheck(sessionId, signal)),
    openWindow: sessionId => unwrap(remote.ideOpenWindow(sessionId)),
    pickFolder: sessionId => unwrap(remote.idePickFolder(sessionId)),
    importExternal: (sessionId, request, signal) => unwrap(remote.ideImportExternal(sessionId, request, signal)),
  }
}
