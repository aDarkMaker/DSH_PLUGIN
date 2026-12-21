const LCS_LIMIT = 180000

export function changedLineNumbers(previous: string, next: string): readonly number[] {
  if (previous === next) return []
  const before = previous.split('\n')
  const after = next.split('\n')
  let prefix = 0
  while (prefix < before.length && prefix < after.length && before[prefix] === after[prefix]) prefix += 1
  let suffix = 0
  while (
    suffix < before.length - prefix
    && suffix < after.length - prefix
    && before[before.length - 1 - suffix] === after[after.length - 1 - suffix]
  ) suffix += 1

  const oldMiddle = before.slice(prefix, before.length - suffix)
  const newMiddle = after.slice(prefix, after.length - suffix)
  if (newMiddle.length === 0) return []

  if (oldMiddle.length === 0) {
    return Array.from({ length: newMiddle.length }, (_, index) => prefix + index + 1)
  }
  if (oldMiddle.length * newMiddle.length > LCS_LIMIT) {
    return Array.from({ length: newMiddle.length }, (_, index) => prefix + index + 1)
  }

  const table = Array.from({ length: oldMiddle.length + 1 }, () => new Int32Array(newMiddle.length + 1))
  for (let i = oldMiddle.length - 1; i >= 0; i -= 1) {
    const row = table[i]!
    const below = table[i + 1]!
    for (let j = newMiddle.length - 1; j >= 0; j -= 1) {
      row[j] = oldMiddle[i] === newMiddle[j]
        ? below[j + 1]! + 1
        : Math.max(below[j]!, row[j + 1]!)
    }
  }

  const changed: number[] = []
  let i = 0
  let j = 0
  while (j < newMiddle.length) {
    if (i < oldMiddle.length && oldMiddle[i] === newMiddle[j]) {
      i += 1
      j += 1
    } else if (i < oldMiddle.length && table[i + 1]![j]! >= table[i]![j + 1]!) {
      i += 1
    } else {
      changed.push(prefix + j + 1)
      j += 1
    }
  }
  return changed
}
