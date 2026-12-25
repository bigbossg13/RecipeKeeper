const BULLETS = /^[\s\-*–—•·‣⁃▢□☐]+/

// "½ cup" keeps its number: only bullets and dashes are stripped from ingredients.
export function splitIngredients(text) {
  return (text || '')
    .split(/\r?\n|[•‣⁃▢☐]/)
    .map(line => line.replace(BULLETS, '').trim())
    .filter(Boolean)
}

const ABBREVIATION = /\b(?:tsp|tsps|tbsp|tbsps|oz|lb|lbs|min|mins|hr|hrs|approx|pkg|qt|pt|no|mr|mrs|ms|dr|st)\.$/i

function splitSentences(paragraph) {
  const steps = []
  for (const part of paragraph.split(/(?<=[.!?])\s+(?=[A-Z])/)) {
    const previous = steps[steps.length - 1]
    if (previous && ABBREVIATION.test(previous)) steps[steps.length - 1] = `${previous} ${part}`
    else steps.push(part)
  }
  return steps
}

// One step per line. A recipe typed as a single paragraph is split at its sentences.
export function splitSteps(text) {
  const lines = (text || '')
    .split(/\r?\n/)
    .map(line => line
      .replace(BULLETS, '')
      .replace(/^step\s*\d+\s*[:.)-]?\s*/i, '')
      .replace(/^\d+\s*[.):]\s+/, '')
      .trim())
    .filter(Boolean)
  return lines.length === 1 ? splitSentences(lines[0]) : lines
}

// Accepts "www.site.com/recipe" as well as full links. Returns '' if it isn't a web link.
export function normalizeUrl(input) {
  const text = (input || '').trim()
  if (!text || /\s/.test(text)) return ''
  const withScheme = /^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`
  try {
    const url = new URL(withScheme)
    const isWeb = url.protocol === 'https:' || url.protocol === 'http:'
    return isWeb && url.hostname.includes('.') ? url.href : ''
  } catch {
    return ''
  }
}

function toDate(value) {
  // Date-only values are local days; new Date('2024-01-05') would shift them by time zone.
  const dayOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '')
  return dayOnly ? new Date(dayOnly[1], dayOnly[2] - 1, dayOnly[3]) : new Date(value)
}

export function dateValue(value) {
  return toDate(value).getTime() || 0
}

export function formatDate(value) {
  const date = toDate(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
}

// "today at 3:42 PM", or the date if it was another day.
export function formatWhen(value) {
  const date = new Date(value)
  if (date.toDateString() !== new Date().toDateString()) return `on ${formatDate(value)}`
  return `today at ${date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
}

export function countOf(n, singular, plural = `${singular}s`) {
  return `${n} ${n === 1 ? singular : plural}`
}
