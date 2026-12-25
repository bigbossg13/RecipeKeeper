import { CATEGORIES, SAMPLE_RECIPES } from '../data/sampleRecipes.js'
import { normalizeUrl } from './recipeText.js'
import { getPhoto, isPhotoData } from './photos.js'

const RECIPES_KEY = 'recipekeeper_recipes'
const DAMAGED_KEY = 'recipekeeper_recipes_damaged'
const BACKUP_KEY = 'recipekeeper_last_backup'
const DELETED_KEY = 'recipekeeper_deleted'
const DRAFT_PREFIX = 'recipekeeper_draft_'

// Half an emoji, or a stray null character, can't be saved online.
const tidy = value => (value.toWellFormed?.() ?? value).replaceAll('\0', '')
const text = value => (typeof value === 'string' ? tidy(value) : '')
const textList = value => (Array.isArray(value) ? value.filter(v => typeof v === 'string').map(tidy) : [])
const isId = value => /^[\w-]{1,100}$/.test(value)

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
    photos: textList(raw.photos).filter(isId),
    favorite: raw.favorite === true,
    createdAt: text(raw.createdAt),
  }
}

const isRecipe = r => r && typeof r === 'object' && isId(String(r.id ?? '')) && text(r.title).trim()

const SAMPLES = SAMPLE_RECIPES.map(cleanRecipe)

export function loadRecipes() {
  let stored = null
  try {
    stored = localStorage.getItem(RECIPES_KEY)
    if (!stored) return SAMPLES
    return JSON.parse(stored).filter(isRecipe).map(cleanRecipe)
  } catch {
    // Keep an unreadable copy aside rather than letting the next save overwrite it.
    try { if (stored) localStorage.setItem(DAMAGED_KEY, stored) } catch { /* storage unavailable */ }
    return SAMPLES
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

/* ── Deleted recipes ── */

// Remembers what was deleted and when, so online saving can delete it on other devices too.
export function loadDeleted() {
  try { return JSON.parse(localStorage.getItem(DELETED_KEY)) || {} } catch { return {} }
}

export function saveDeleted(deleted) {
  try { localStorage.setItem(DELETED_KEY, JSON.stringify(deleted)) } catch { /* only matters for online saving */ }
}

/* ── Photos in use ── */

// Returns null when it isn't certain, so that no photo is cleared by mistake.
export function photosInUse() {
  try {
    if (!localStorage.getItem(RECIPES_KEY) || localStorage.getItem(DAMAGED_KEY)) return null
    const used = new Set(loadRecipes().flatMap(r => r.photos))
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(DRAFT_PREFIX)) (JSON.parse(localStorage.getItem(key)).photos || []).forEach(id => used.add(id))
    }
    return used
  } catch {
    return null
  }
}

/* ── Backups ── */

export function lastBackupDate() {
  try { return localStorage.getItem(BACKUP_KEY) || '' } catch { return '' }
}

export const stampOf = recipe => recipe.updatedAt || recipe.createdAt || ''

// Always later than the version it replaces, even if a device's clock is wrong.
export function nextStamp(previous = '') {
  const last = Date.parse(previous) || 0
  return new Date(Math.max(Date.now(), last + 1)).toISOString()
}

const sampleById = new Map(SAMPLES.map(r => [r.id, JSON.stringify(r)]))
export const isUntouchedSample = recipe => sampleById.get(recipe.id) === JSON.stringify(cleanRecipe(recipe))

export function recipesNotBackedUp(recipes, lastBackup) {
  return recipes.filter(r => !isUntouchedSample(r) && (!lastBackup || stampOf(r) > lastBackup))
}

// Photos go in as they are, so the one file holds everything.
async function backupFile(recipes, savedAt) {
  const parts = [`{"app":"RecipeKeeper","savedAt":${JSON.stringify(savedAt)},"recipes":${JSON.stringify(recipes)},"photos":{`]
  let missing = 0
  let first = true
  for (const id of new Set(recipes.flatMap(r => r.photos))) {
    const image = await getPhoto(id).catch(() => null)
    if (!image) { missing++; continue }
    parts.push(`${first ? '' : ','}${JSON.stringify(id)}:${JSON.stringify(image)}`)
    first = false
  }
  parts.push('}}')
  return { file: new Blob(parts, { type: 'application/json' }), missing }
}

// Resolves to when it was saved, and how many photos couldn't be included.
export async function downloadBackup(recipes) {
  const now = new Date()
  const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-')
  const { file, missing } = await backupFile(recipes, now.toISOString())
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = `my-recipes-${day}.json`
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 10000)
  try { localStorage.setItem(BACKUP_KEY, now.toISOString()) } catch { /* only affects the reminder */ }
  return { savedAt: now.toISOString(), missing }
}

// Returns { recipes, photos }, or null when the file isn't one of our backups.
export function readBackup(fileText) {
  try {
    const data = JSON.parse(fileText)
    const list = Array.isArray(data) ? data : data.recipes
    if (!Array.isArray(list)) return null
    const recipes = list.filter(isRecipe).map(cleanRecipe)
    if (!recipes.length) return null
    const photos = Object.entries(data.photos || {}).filter(([id, image]) => isId(id) && isPhotoData(image))
    return { recipes, photos }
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
      const newer = stampOf(recipe) > stampOf(merged[index])
      if (newer || (isUntouchedSample(merged[index]) && !isUntouchedSample(recipe))) {
        merged[index] = recipe
        updated++
      }
    }
  }
  return { merged, added, updated }
}

/* ── Changes from the family's online copy ── */

// The newer version of each recipe wins, whichever device it came from.
export function mergeRows(current, deleted, rows) {
  const list = [...current]
  const gone = { ...deleted }
  for (const row of rows) {
    const index = list.findIndex(r => r.id === row.id)
    const localStamp = index === -1 ? gone[row.id] : stampOf(list[index])
    if (localStamp !== undefined && row.stamp <= localStamp) continue
    if (row.deleted) {
      if (index !== -1) list.splice(index, 1)
      gone[row.id] = row.stamp
    } else if (isRecipe(row.data)) {
      const recipe = cleanRecipe({ ...row.data, id: row.id })
      if (index === -1) list.unshift(recipe)
      else list[index] = recipe
      delete gone[row.id]
    }
  }
  return { list, deleted: gone }
}
