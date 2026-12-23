export function buildFoldMarker(open: boolean, animate: boolean): HTMLElement {
  const marker = document.createElement('span')
  marker.className = `gps-ide-foldMarker ${open ? 'is-open' : 'is-closed'}${animate ? ' is-animating' : ''}`
  marker.title = open ? 'Fold line' : 'Unfold line'
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  icon.setAttribute('class', 'gps-ide-foldChevron')
  icon.setAttribute('viewBox', '0 0 12 12')
  icon.setAttribute('width', '12')
  icon.setAttribute('height', '12')
  icon.setAttribute('aria-hidden', 'true')
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', 'M4.25 2.75 7.5 6l-3.25 3.25')
  path.setAttribute('fill', 'none')
  path.setAttribute('stroke', 'currentColor')
  path.setAttribute('stroke-width', '1.4')
  path.setAttribute('stroke-linecap', 'round')
  path.setAttribute('stroke-linejoin', 'round')
  icon.append(path)
  marker.append(icon)
  return marker
}
