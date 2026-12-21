import { registerPlugin } from './plugin.ts'

export const inject = []

export function apply(ctx: { effect(work: () => (() => void) | void, label?: string): void }): void {
  ctx.effect(() => registerPlugin(), 'ide-markdown-all-in-one: contribution')
}
