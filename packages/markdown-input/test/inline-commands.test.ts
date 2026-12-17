import { describe, expect, test } from 'bun:test'
import { InlineCommandRegistry, commandListOf } from '../src/client/inline-commands.ts'

interface Source {
  trigger: string
  name: string
  candidates(session: { sessionId: string }, request: { query: string; position: 'leading' | 'inline' }): Promise<{ name: string; hint?: string }[]>
  onPick(pick: unknown): string | undefined
}

function harness(draft: string) {
  let source: Source | undefined
  let replacements: string[] = []
  let calls = 0
  const registry = new InlineCommandRegistry(async () => {
    calls++
    return {
      ok: true,
      value: [
        { name: 'plan', description: 'Enter or leave plan mode', input: { hint: '[off|message]' } },
        { name: 'goal', description: 'Work toward a long-running objective', input: { hint: '[objective]' } },
        { name: 'compact', description: 'Compact this session' },
      ],
    }
  })
  const disposeView = registry.attach('s1', {
    snapshot: () => ({ draft }),
    replace: text => { replacements.push(text) },
  })
  const dispose = registry.register({
    registerSource(candidate: unknown) {
      source = candidate as Source
      return () => {}
    },
    sessionOf() { throw new Error('unused') },
  })
  return {
    get source() { return source! },
    get replacements() { return replacements },
    get calls() { return calls },
    dispose() { dispose(); disposeView() },
  }
}

describe('inline slash command source', () => {
  test('contributes input-bearing host commands only at inline positions', async () => {
    const h = harness('hello /pl')
    const inline = await h.source.candidates({ sessionId: 's1' }, { query: 'pl', position: 'inline' })
    expect(inline.map(candidate => candidate.name)).toEqual(['plan'])
    const leading = await h.source.candidates({ sessionId: 's1' }, { query: 'pl', position: 'leading' })
    expect(leading).toEqual([])
    const all = await h.source.candidates({ sessionId: 's1' }, { query: '', position: 'inline' })
    expect(all.map(candidate => candidate.name)).toEqual(['plan', 'goal'])
  })

  test('rewrites an inline pick into the leading command form', async () => {
    const h = harness('hello /pl')
    expect(h.source.onPick({
      candidate: { name: 'plan' },
      session: { sessionId: 's1' },
      action: 'pick',
      span: { start: 6, end: 9 },
    })).toBe('handled')
    expect(h.replacements).toEqual(['/plan hello'])
  })

  test('keeps text after the inline token as the command arguments', async () => {
    const h = harness('hello /plan world')
    h.source.onPick({
      candidate: { name: 'plan' },
      session: { sessionId: 's1' },
      action: 'pick',
      span: { start: 6, end: 11 },
    })
    expect(h.replacements).toEqual(['/plan hello world'])
  })

  test('ignores leading picks and drill actions', () => {
    const h = harness('/pl')
    expect(h.source.onPick({
      candidate: { name: 'plan' }, session: { sessionId: 's1' }, action: 'pick', span: { start: 0, end: 3 },
    })).toBeUndefined()
    expect(h.replacements).toEqual([])
  })

  test('unwraps the Remote command list envelope', () => {
    expect(commandListOf({ ok: true, value: [{ name: 'plan' }] })).toHaveLength(1)
    expect(commandListOf([{ name: 'plan' }])).toHaveLength(1)
    expect(() => commandListOf({ ok: false, error: { message: 'nope' } })).toThrow()
  })
})
