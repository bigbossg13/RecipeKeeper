import { CATEGORIES, SAMPLE_RECIPES } from '../data/sampleRecipes.js'
import { normalizeUrl } from './recipeText.js'

const RECIPES_KEY = 'recipekeeper_recipes'
const DAMAGED_KEY = 'recipekeeper_recipes_damaged'
const BACKUP_KEY = 'recipekeeper_last_backup'

const text = value => (typeof value === 'string' ? value : '')
const textList = value => (Array.isArray(value) ? value.filter(v => typeof v === 'string') : [])

// Fills any gaps so a page never breaks on an old or hand-edited recipe.
function cleanRecipe(raw) {
  const url = normalizeUrl(raw.url)
  return {
    ...raw,
    id: String(raw.id),
    title: text(raw.title),
    category: CATEGORIES.includes(raw.category) ? raw.category : 'dinner',
    cuisine: text(raw.cuisine),
    type: text(raw.type),
    source: raw.source === 'url' ? 'url' : 'manual',
    // The first sample recipes linked to placeholder pages that don't exist.
    url: url.startsWith('https://example.com/') ? '' : url,
    image: normalizeUrl(raw.image),
    description: text(raw.description),
    ingredients: textList(raw.ingredients),
    instructions: text(raw.instructions),
    tags: textList(raw.tags),
    createdAt: text(raw.createdAt),
  }
}

const isRecipe = r => r && typeof r === 'object' && r.id != null && text(r.title).trim()

export function loadRecipes() {
  let stored = null
  try {
    stored = localStorage.getItem(RECIPES_KEY)
    if (!stored) return SAMPLE_RECIPES
    return JSON.parse(stored).filter(isRecipe).map(cleanRecipe)
  } catch {
    // Keep an unreadable copy aside rather than letting the next save overwrite it.
    try { if (stored) localStorage.setItem(DAMAGED_KEY, stored) } catch { /* storage unavailable */ }
    return SAMPLE_RECIPES
  }
}

export function saveRecipes(recipes) {
  try {
    localStorage.setItem(RECIPES_KEY, JSON.stringify(recipes))
    return true
  } catch {
    return false
  }
}

export const isRecipesKey = key => key === RECIPES_KEY || key === null

/* ── Backups ── */

export function lastBackupDate() {
  try { return localStorage.getItem(BACKUP_KEY) || '' } catch { return '' }
}

const changedAt = recipe => recipe.updatedAt || recipe.createdAt || ''

const sampleById = new Map(SAMPLE_RECIPES.map(r => [r.id, JSON.stringify(cleanRecipe(r))]))
const isUntouchedSample = recipe => sampleById.get(recipe.id) === JSON.stringify(cleanRecipe(recipe))

export function recipesNotBackedUp(recipes, lastBackup) {
  return recipes.filter(r => !isUntouchedSample(r) && (!lastBackup || changedAt(r) > lastBackup))
}

export function downloadBackup(recipes) {
  const now = new Date()
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-')
  const file = new Blob(
    [JSON.stringify({ app: 'RecipeKeeper', savedAt: now.toISOString(), recipes }, null, 2)],
    { type: 'application/json' },
  )
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = `my-recipes-${day}.json`
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 10000)
  try { localStorage.setItem(BACKUP_KEY, now.toISOString()) } catch { /* only affects the reminder */ }
  return now.toISOString()
}

// Returns null when the file isn't one of our backups.
export function readBackup(fileText) {
  try {
    const data = JSON.parse(fileText)
    const list = Array.isArray(data) ? data : data.recipes
    if (!Array.isArray(list)) return null
    const recipes = list.filter(isRecipe).map(cleanRecipe)
    return recipes.length ? recipes : null
  } catch {
    return null
  }
}

// Restoring only ever adds: nothing on this device is deleted, and the newer version of a recipe wins.
export function mergeBackup(current, incoming) {
  const merged = [...current]
  let added = 0
  let updated = 0
  for (const recipe of incoming) {
    const index = merged.findIndex(r => r.id === recipe.id)
    if (index === -1) {
      merged.push(recipe)
      added++
    } else if (JSON.stringify(merged[index]) !== JSON.stringify(recipe)) {
      const newer = changedAt(recipe) > changedAt(merged[index])
      if (newer || (isUntouchedSample(merged[index]) && !isUntouchedSample(recipe))) {
        merged[index] = recipe
        updated++
      }
    }
  }
  return { merged, added, updated }
}
