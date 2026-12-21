export function workspaceFolderName(root: string): string {
  const trimmed = root.replace(/[\\/]+$/, '')
  if (trimmed === '') return root
  return trimmed.slice(Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\')) + 1)
}
