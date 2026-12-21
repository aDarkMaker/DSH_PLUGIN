import { describe, expect, test } from 'bun:test'
import { workspaceFolderName } from '../src/client/workspace-name.ts'

describe('IDE workspace folder name', () => {
  test('shows the last path segment for POSIX and Windows workspace roots', () => {
    expect(workspaceFolderName('/Users/orange/Projects/DSH_PLUGIN')).toBe('DSH_PLUGIN')
    expect(workspaceFolderName('/Users/orange/Projects/My Project/')).toBe('My Project')
    expect(workspaceFolderName('C:\\Users\\orange\\Projects\\My Repo')).toBe('My Repo')
    expect(workspaceFolderName('C:\\Users\\orange\\Projects\\My Repo\\')).toBe('My Repo')
    expect(workspaceFolderName('/')).toBe('/')
  })
})
