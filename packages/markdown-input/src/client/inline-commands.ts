export type TriggerTier = 'plain' | 'claimed' | 'frozen'

export interface TriggerControllerLike {
  track(draft: string, caret: number, guard: { readonly tier: TriggerTier }, draftRev: number): void
}

export interface InputTriggerRegistryLike {
  registerSource(source: unknown): () => void
  sessionOf(actx: unknown): TriggerControllerLike
}

export interface InlineDraftHandle {
  snapshot(): { readonly draft: string }
  replace(text: string): void
}

interface HostCommand {
  readonly name: string
  readonly description?: string
  readonly input?: { readonly hint?: string }
}

interface SlashCandidateRequest {
  readonly query: string
  readonly position: 'leading' | 'inline'
}

interface SlashPick {
  readonly candidate: { readonly name: string }
  readonly session: { readonly sessionId: string }
  readonly action: 'pick' | 'drill'
  readonly span: { readonly start: number; readonly end: number }
}

function isHostCommand(value: unknown): value is HostCommand {
  return typeof value === 'object' && value !== null
    && typeof (value as { name?: unknown }).name === 'string'
}

export function commandListOf(result: unknown): readonly HostCommand[] {
  if (Array.isArray(result)) return result.filter(isHostCommand)
  if (typeof result !== 'object' || result === null) return []
  const envelope = result as { ok?: unknown; value?: unknown; error?: { message?: unknown } }
  if (envelope.ok === false) {
    throw new Error(typeof envelope.error?.message === 'string' ? envelope.error.message : 'command catalog unavailable')
  }
  return Array.isArray(envelope.value) ? envelope.value.filter(isHostCommand) : []
}

function fuzzyMatch(text: string, query: string): boolean {
  let at = 0
  for (const char of query) {
    at = text.indexOf(char, at)
    if (at === -1) return false
    at += 1
  }
  return true
}

/**
 * Inline `/plan` and `/goal` are filtered out by the official command source
 * because their Host commands declare an input hint. This source contributes
 * those commands at inline positions and rewrites the pick into the leading
 * command form the input machine adjudicates on submit.
 */
export class InlineCommandRegistry {
  private readonly views = new Map<string, InlineDraftHandle>()
  private readonly catalogs = new Map<string, { at: number; commands: readonly HostCommand[] }>()

  constructor(
    private readonly listCommands: (sessionId: string) => Promise<unknown>,
    private readonly now: () => number = () => Date.now(),
  ) {}

  attach(sessionId: string, view: InlineDraftHandle): () => void {
    this.views.set(sessionId, view)
    return () => {
      if (this.views.get(sessionId) === view) this.views.delete(sessionId)
    }
  }

  private async catalog(sessionId: string): Promise<readonly HostCommand[]> {
    const cached = this.catalogs.get(sessionId)
    if (cached !== undefined && this.now() - cached.at < 30_000) return cached.commands
    const commands = commandListOf(await this.listCommands(sessionId))
    this.catalogs.set(sessionId, { at: this.now(), commands })
    return commands
  }

  register(inputTriggers: InputTriggerRegistryLike): () => void {
    return inputTriggers.registerSource({
      trigger: '/',
      name: 'markdown-input-inline-commands',
      order: -10,
      showGroupTitle: false,
      candidates: async (session: { sessionId: string }, request: SlashCandidateRequest) => {
        if (request.position !== 'inline') return []
        let commands: readonly HostCommand[]
        try {
          commands = await this.catalog(session.sessionId)
        } catch (error) {
          console.warn('[markdown-input] inline command catalog unavailable', error)
          return []
        }
        const query = request.query.trim().toLowerCase()
        return commands
          .filter(command => command.input !== undefined)
          .filter(command => query === ''
            || fuzzyMatch(command.name.toLowerCase(), query)
            || fuzzyMatch((command.description ?? '').toLowerCase(), query))
          .map(command => ({
            name: command.name,
            description: command.description,
            hint: command.input?.hint,
          }))
      },
      onPick: (pick: SlashPick) => {
        if (pick.action !== 'pick') return undefined
        const view = this.views.get(pick.session.sessionId)
        if (view === undefined) return undefined
        const { draft } = view.snapshot()
        if (pick.span.start < 0 || pick.span.end > draft.length || pick.span.start >= pick.span.end) return undefined
        if (draft.slice(0, pick.span.start).trim() === '') return undefined
        const rest = `${draft.slice(0, pick.span.start)}${draft.slice(pick.span.end)}`
          .replace(/[ \t]{2,}/g, ' ')
          .replace(/[ \t]+\n/g, '\n')
          .replace(/\n[ \t]+/g, '\n')
          .trim()
        const token = `/${pick.candidate.name}`
        view.replace(rest === '' ? `${token} ` : `${token} ${rest}`)
        return 'handled'
      },
    })
  }
}
