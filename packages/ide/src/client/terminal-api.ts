export type TerminalPhase = 'idle' | 'loading' | 'creating' | 'connecting' | 'connected' | 'disconnected' | 'closing' | 'closed' | 'failed'

export interface TerminalInfo {
  readonly id: string
  readonly title: string
  readonly cwd: string
  readonly cols: number
  readonly rows: number
  readonly state: 'running' | 'exited' | 'failed'
  readonly exitCode: number | null
  readonly error?: string
  readonly origin?: string
  readonly control?: string
}

export interface TerminalEnvironment {
  readonly cwd: string
  readonly maxInputBytes: number
  readonly maxBufferedBytes: number
  readonly maxCols: number
  readonly maxRows: number
  readonly scrollback: number
}

export type TerminalFrame =
  | { readonly type: 'snapshot'; readonly sequence: number; readonly screen: string; readonly info: TerminalInfo; readonly writable: boolean }
  | { readonly type: 'output'; readonly sequence: number; readonly data: string }
  | { readonly type: 'state'; readonly info: TerminalInfo; readonly writable: boolean }
  | { readonly type: 'ack'; readonly sequence: number; readonly refusal?: string }

export interface TerminalRenderFrame {
  readonly revision: number
  readonly frame: TerminalFrame
}

export interface TerminalViewState {
  readonly phase: TerminalPhase
  readonly environment?: TerminalEnvironment
  readonly title?: string
  readonly info?: TerminalInfo
  readonly writable: boolean
  readonly render?: TerminalRenderFrame
  readonly error?: string
  readonly issue?: string
}

export interface TerminalSnapshot<T> {
  getSnapshot(): T
  subscribe(listener: () => void): () => void
}

export interface TerminalViewHandle {
  readonly id: string
  readonly state: TerminalSnapshot<TerminalViewState>
  mount(): () => void
  refresh(): Promise<void>
  connect(): void
  write(data: string, typed?: boolean): void
  resize(cols: number, rows: number): void
  acknowledge(revision: number): void
  close(): Promise<void>
}

export interface TerminalRetentionTab {
  readonly sessionId: string
  readonly tabId: string
  readonly contentId: string
  readonly kind?: string
}

export interface WebTerminalsService {
  view(sessionId: string, key: string, contentId: string, terminalId?: string, shellPath?: string): TerminalViewHandle
  retainTabs(tabs: readonly TerminalRetentionTab[]): void
  close(sessionId: string, key: string, contentId: string, terminalId?: string): void
}

export interface SidebarOpenTab {
  readonly sessionId: string
  readonly tabId: string
  readonly kind: string
  readonly contentId: string
}

export interface SidebarRightService {
  readonly openTabs: TerminalSnapshot<readonly SidebarOpenTab[]>
  readonly mounted: TerminalSnapshot<string | undefined>
  close(tabId: string): void
}
