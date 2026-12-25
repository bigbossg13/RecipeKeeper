const KEY = 'recipekeeper_shopping'

const isItem = i => i && typeof i.id === 'string' && typeof i.text === 'string'

export function loadShopping() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY))
    return Array.isArray(list) ? list.filter(isItem) : []
  } catch {
    return []
  }
}

export function saveShopping(items) {
  try {
    localStorage.setItem(KEY, JSON.stringify(items))
    return true
  } catch {
    return false
  }
}

export const isShoppingKey = key => key === KEY || key === null

// `from` is the recipe's name, or '' for something typed in by hand.
export const newItems = (lines, from = '') =>
  lines.map(text => ({ id: crypto.randomUUID(), text, from, done: false }))

export function groupByRecipe(items) {
  const groups = new Map()
  for (const item of items) groups.set(item.from || '', [...(groups.get(item.from || '') || []), item])
  // Things added by hand go last.
  return [...groups].sort(([a], [b]) => (a === '') - (b === ''))
}

export function shoppingText(items) {
  const groups = groupByRecipe(items.filter(i => !i.done))
  return ['Shopping list', ...groups.map(([from, list]) =>
    [groups.length > 1 || from ? `${from || 'Other things'}:` : '', ...list.map(i => `- ${i.text}`)].filter(Boolean).join('\n'),
  )].join('\n\n')
}
