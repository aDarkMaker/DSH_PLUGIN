import { describe, expect, test } from 'bun:test'
import { workspacePath } from '../src/client/workspace-path.ts'

describe('IDE workspace path for desktop drag', () => {
  test('joins POSIX roots without altering backslashes in names', () => {
    expect(workspacePath('/Users/me/project', 'src/a.ts')).toBe('/Users/me/project/src/a.ts')
    expect(workspacePath('/', 'README.md')).toBe('/README.md')
    expect(workspacePath('/Users/me/project', 'name\\with\\slash.txt')).toBe('/Users/me/project/name\\with\\slash.txt')
    expect(workspacePath('/Users/me/project', '')).toBe('/Users/me/project')
  })

  test('uses native separators for Windows drive and UNC workspace roots', () => {
    expect(workspacePath('C:\\Users\\me\\project', 'src/a.ts')).toBe('C:\\Users\\me\\project\\src\\a.ts')
    expect(workspacePath('C:/Users/me/project/', 'src/a.ts')).toBe('C:\\Users\\me\\project\\src\\a.ts')
    expect(workspacePath('C:\\', 'src/a.ts')).toBe('C:\\src\\a.ts')
    expect(workspacePath('\\\\server\\share\\project', 'src/a.ts')).toBe('\\\\server\\share\\project\\src\\a.ts')
  })
})
