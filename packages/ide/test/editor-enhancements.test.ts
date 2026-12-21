import { describe, expect, test } from 'bun:test'
import { ensureSyntaxTree } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import { classHighlighter, highlightTree } from '@lezer/highlight'
import { languageForPath, languageName } from '../src/client/language.ts'
import { colorMatches, colorToHex } from '../src/client/editor-enhancements.ts'

function highlightedTokens(path: string, doc: string): readonly string[] {
  const state = EditorState.create({ doc, extensions: [languageForPath(path)] })
  const tree = ensureSyntaxTree(state, state.doc.length, 3000)
  expect(tree).not.toBeNull()
  const tokens: string[] = []
  highlightTree(tree!, classHighlighter, (_from, _to, classes) => { tokens.push(classes) })
  return tokens
}

describe('IDE editor enhancements', () => {
  test('recognizes color literals without importing extension-specific decorations', () => {
    expect(colorToHex('#abc')).toBe('#aabbcc')
  })

  test('recognizes short, alpha and functional color literals in order', () => {
    expect(colorMatches('color: #abc; border: #11223344; fill: rgb(1, 2, 3);')).toEqual([
      { from: 7, to: 11, value: '#abc' },
      { from: 21, to: 30, value: '#11223344' },
      { from: 38, to: 50, value: 'rgb(1, 2, 3)' },
    ])
    expect(colorMatches('#1234567')).toEqual([])
  })

  test('converts hex, rgb and hsl literals into picker-safe hex and rejects invalid values', () => {
    expect(colorToHex('#abc')).toBe('#aabbcc')
    expect(colorToHex('#11223344')).toBe('#112233')
    expect(colorToHex('rgb(1, 2, 3)')).toBe('#010203')
    expect(colorToHex('rgba(100% 0% 0% / 50%)')).toBe('#ff0000')
    expect(colorToHex('hsl(120deg 50% 50% / 20%)')).toBe('#40bf40')
    expect(colorToHex('rgb(nope)')).toBeNull()
    expect(colorMatches('rgb(nope) #12345')).toEqual([])
  })

  test('labels common language families and keeps unknown files on the plain-text fallback', () => {
    expect(languageName('src/Main.java')).toBe('Java')
    expect(languageName('src/view.tsx')).toBe('TSX')
    expect(languageName('styles.scss')).toBe('SCSS')
    expect(languageName('Dockerfile')).toBe('Dockerfile')
    expect(languageName('unknown.zzz')).toBe('Plain text')
  })

  test('native and legacy grammars both produce keyword and comment tokens', () => {
    for (const [path, doc] of [
      ['app.ts', '// note\nexport const count: number = 1\n'],
      ['main.py', '# note\ndef count():\n    return 1\n'],
      ['Main.java', '// note\npublic class Main {}\n'],
      ['script.sh', '# note\nif true; then echo ok; fi\n'],
    ] as const) {
      const tokens = highlightedTokens(path, doc)
      expect(tokens.some(classes => classes.includes('tok-comment'))).toBe(true)
      expect(tokens.some(classes => classes.includes('tok-keyword') || classes.includes('tok-typeName'))).toBe(true)
    }
  })
})
