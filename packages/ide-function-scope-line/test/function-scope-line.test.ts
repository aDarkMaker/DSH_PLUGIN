import { describe, expect, test } from 'bun:test'
import { functionScopeAtLine } from '../src/client/function-scope.ts'

describe('Function Scope Line plugin', () => {
  test('keeps the function scope visible anywhere inside brace and Python functions', () => {
    const js = 'const a = 1\nfunction demo(x) {\n  if (x) {\n    return x\n  }\n}\nconst b = 2'
    for (const lineIndex of [1, 2, 3, 4, 5]) {
      expect(functionScopeAtLine(js, lineIndex, 'ts')).toEqual({ startLine: 1, endLine: 5 })
    }
    expect(functionScopeAtLine(js, 0, 'ts')).toBeNull()
    expect(functionScopeAtLine(js, 6, 'ts')).toBeNull()
    const py = 'def demo(x):\n    if x:\n        return x\n    return 0\nnext_value = 2'
    for (const lineIndex of [0, 1, 2, 3]) {
      expect(functionScopeAtLine(py, lineIndex, 'py')).toEqual({ startLine: 0, endLine: 3 })
    }
    expect(functionScopeAtLine(py, 4, 'py')).toBeNull()
  })

  test('returns the innermost function and keeps the first line of multiline signatures', () => {
    const nested = 'function outer() {\n  function inner() {\n    return 1\n  }\n  return inner()\n}\n'
    expect(functionScopeAtLine(nested, 2, 'ts')).toEqual({ startLine: 1, endLine: 3 })
    expect(functionScopeAtLine(nested, 4, 'ts')).toEqual({ startLine: 0, endLine: 5 })
    const multiline = 'const a = 1\nexport function demo(\n  value: number,\n) {\n  if (value > 0) {\n    return value\n  }\n}\nconst b = 2'
    expect(functionScopeAtLine(multiline, 5, 'ts')).toEqual({ startLine: 1, endLine: 7 })
  })
})
