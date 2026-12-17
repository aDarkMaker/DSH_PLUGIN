export function normalizeUrl(input: string, appOrigin: string): string | null {
  const trimmed = input.trim()
  if (trimmed === '') return null
  let candidate = trimmed
  if (!candidate.includes('://')) {
    const lower = candidate.toLowerCase()
    const loopback = lower.startsWith('localhost') || lower.startsWith('127.') || lower.startsWith('[::1]') || lower.startsWith('0.0.0.0')
    candidate = `${loopback ? 'http' : 'https'}://${candidate}`
  }
  let url: URL
  try {
    url = new URL(candidate)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  if (url.username !== '' || url.password !== '') return null
  if (appOrigin !== '' && url.origin === appOrigin) return null
  return url.href
}
