export interface EnterKeyModifiers {
  readonly ctrlKey?: boolean
  readonly metaKey?: boolean
  readonly altKey?: boolean
  readonly shiftKey?: boolean
}

export function isSubmitEnter(event: EnterKeyModifiers): boolean {
  return event.ctrlKey === true && event.metaKey !== true && event.altKey !== true && event.shiftKey !== true
}
