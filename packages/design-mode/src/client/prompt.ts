import type { DesignNote, ElementInfo, Mark, PageInfo, Rect } from './protocol.ts'
import { markBounds, noteBounds } from './geometry.ts'

function clip(value: string, max: number): string {
  const flat = value.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat
}

function quoted(value: string): string {
  return JSON.stringify(value)
}

export function elementLabel(element: Pick<ElementInfo, 'tag' | 'id' | 'classes'>): string {
  const id = element.id === '' ? '' : `#${element.id}`
  const classes = element.classes.length === 0 ? '' : `.${element.classes.slice(0, 3).join('.')}`
  return `${element.tag}${id}${classes}`
}

function rectLine(rect: Rect): string {
  const round = (value: number): number => Math.round(value * 10) / 10
  return `x=${round(rect.x)} y=${round(rect.y)} width=${round(rect.width)} height=${round(rect.height)} (viewport CSS px)`
}

function describeMark(mark: Mark): string {
  if (mark.kind === 'draw') {
    return `freehand stroke through ${mark.points.length} point(s), bounding box ${rectLine(markBounds(mark))}`
  }
  return `${mark.shape} from (${Math.round(mark.from.x)}, ${Math.round(mark.from.y)}) to (${Math.round(mark.to.x)}, ${Math.round(mark.to.y)})`
}

function elementBlock(element: ElementInfo, index: number): string[] {
  const lines: string[] = []
  lines.push(`${index + 1}. <${elementLabel(element)}> ${element.text === '' ? '(no visible text)' : quoted(clip(element.text, 120))}`)
  lines.push(`   selector: ${element.selector}`)
  lines.push(`   xpath: ${element.xpath}`)
  lines.push(`   box: ${rectLine(element.rect)}`)
  if (Object.keys(element.attributes).length > 0) {
    lines.push(`   attributes: ${Object.entries(element.attributes).map(([name, value]) => `${name}=${quoted(clip(value, 120))}`).join('; ')}`)
  }
  const computed = Object.entries(element.computed)
  if (computed.length > 0) {
    lines.push(`   computed styles: ${computed.map(([name, value]) => `${name}: ${clip(value, 140)}`).join('; ')}`)
  }
  const styles = Object.entries(element.styles)
  if (styles.length > 0) {
    lines.push(`   additional styles: ${styles.map(([name, value]) => `${name}: ${clip(value, 140)}`).join('; ')}`)
  }
  if (element.component !== undefined) {
    const component = element.component
    const stack = component.stack.length > 0 ? component.stack.join(' <- ') : '(unnamed)'
    lines.push(`   components: ${stack} (framework: ${component.framework}, nearest first)`)
    const props = Object.entries(component.props)
    if (props.length > 0) lines.push(`   component props: ${props.map(([name, value]) => `${name}=${clip(value, 100)}`).join('; ')}`)
  }
  const tokens = Object.entries(element.designTokens)
  if (tokens.length > 0) {
    lines.push(`   matching CSS variables: ${tokens.map(([name, value]) => `${name}: ${clip(value, 80)}`).join('; ')}`)
  }
  if (element.ancestors.length > 0) lines.push(`   ancestors: ${element.ancestors.join(' <- ')}`)
  return lines
}

export function buildDesignPrompt(notes: readonly DesignNote[], page: PageInfo): string {
  const lines: string[] = []
  lines.push('Design Mode request: update the app frontend code for the visual changes below.')
  lines.push('')
  lines.push(`Running page: ${page.url}${page.title === '' ? '' : ` (${quoted(clip(page.title, 120))})`}`)
  lines.push(`Viewport: ${Math.round(page.viewport.width)} x ${Math.round(page.viewport.height)} CSS px, device pixel ratio ${page.viewport.dpr}.`)
  lines.push('The annotations were made over a frozen screenshot of this page. Treat CSS/text edits as the intended design: implement them in the actual source components and styles (prefer existing tokens and classes), not only as DOM patches.')
  lines.push(`Notes in this request: ${notes.length}. Apply every note. Screenshot crops for the notes are attached in order.`)
  lines.push('')

  notes.forEach((note, noteIndex) => {
    lines.push(`--- Design note ${noteIndex + 1} of ${notes.length} ---`)
    const instruction = note.text.trim()
    lines.push(instruction === '' ? 'Instruction: (none typed; infer the change from the targets and edits below)' : `Instruction: ${instruction}`)
    lines.push('')
    if (note.targets.length === 0) {
      lines.push('Selected elements: none (area or freehand annotation only)')
    } else {
      lines.push(`Selected elements (${note.targets.length}):`)
      note.targets.forEach((element, index) => { lines.push(...elementBlock(element, index)) })
    }
    if (note.area !== undefined) {
      lines.push('')
      lines.push(`Marked area: ${rectLine(note.area)}`)
      if (note.areaElements !== undefined && note.areaElements.length > 0) {
        lines.push(`Elements sampled inside the area: ${note.areaElements.map(element => `<${elementLabel(element)}>${element.text === '' ? '' : ` ${quoted(clip(element.text, 60))}`}`).join(', ')}`)
      }
    }
    if (note.marks.length > 0) {
      lines.push('')
      lines.push(`Drawn markup (${note.marks.length}):`)
      for (const mark of note.marks) lines.push(`- ${describeMark(mark)}`)
    }
    if (note.cssEdits.length > 0) {
      lines.push('')
      lines.push('CSS edits from the inspector (preview only, not yet in source):')
      for (const edit of note.cssEdits) {
        lines.push(`- ${edit.property}: ${clip(edit.before, 120)} -> ${clip(edit.after, 120)} on ${edit.target}`)
      }
    }
    if (note.textEdits.length > 0) {
      lines.push('')
      lines.push('In-place text edits (preview only, not yet in source):')
      for (const edit of note.textEdits) lines.push(`- ${quoted(clip(edit.before, 160))} -> ${quoted(clip(edit.after, 160))} on ${edit.target}`)
    }
    const bounds = noteBounds(note)
    if (bounds !== null) lines.push('', `Annotated region: ${rectLine(bounds)}`)
    lines.push('Screenshot: attached for this note, cropped around the annotated region with the markup drawn on top.')
    lines.push('')
  })

  lines.push('Implement the changes in the source code, then verify them in the running app. Keep the diff scoped to the referenced UI.')
  return lines.join('\n')
}
