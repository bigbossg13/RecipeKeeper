import { CUISINES, RECIPE_TYPES } from '../data/sampleRecipes.js'
import { FETCH_RECIPE_URL } from '../config.js'
import { normalizeUrl } from './recipeText.js'

// Recipe sites describe their recipes in "JSON-LD" data. Our own helper reads the page first.
// If it can't, two free services get a turn: microlink (a few lookups a day), then allorigins.
const LD_SELECTOR = 'script[type="application/ld+json"]'

function plainText(value) {
  if (value == null) return ''
  const doc = new DOMParser().parseFromString(String(value), 'text/html')
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim()
}

const asList = value => (value == null ? [] : Array.isArray(value) ? value : [value])

function findRecipe(node) {
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findRecipe(item)
      if (found) return found
    }
    return null
  }
  if (!node || typeof node !== 'object') return null
  // Many sites use several types at once, e.g. ["Recipe", "NewsArticle"].
  if (asList(node['@type']).includes('Recipe')) return node
  return findRecipe(node['@graph']) || findRecipe(node.mainEntity)
}

function readSteps(value) {
  return asList(value).flatMap(step => {
    if (typeof step === 'string') {
      return step.split(/\r?\n|<\/(?:p|li)>|<br\s*\/?>/i).map(plainText)
    }
    if (step?.itemListElement) return readSteps(step.itemListElement)
    return [plainText(step?.text || step?.name)]
  }).filter(Boolean)
}

function readImage(value) {
  const first = asList(value)[0]
  return normalizeUrl(typeof first === 'string' ? first : first?.url)
}

function guessCategory(value, title) {
  const text = asList(value).join(' ').toLowerCase()
  if (/\b(desserts?|cakes?|cookies?|brownies?|fudge|candy|pies?)\b/.test(text)) return 'dessert'
  if (/breakfast|brunch/.test(text)) return 'breakfast'
  if (/snack|appetizer|starter/.test(text)) return 'snacks'
  if (/dinner|main|entree|supper/.test(text)) return 'dinner'
  if (/lunch/.test(text)) return 'lunch'
  // Names are only trusted for things that are always sweet ("pie" and "cake" can be savory).
  if (/\b(brownies?|fudge|cookies?|cupcakes?|cobbler|ice cream)\b/i.test(title)) return 'dessert'
  return ''
}

const TYPES_IN_NAMES = RECIPE_TYPES.filter(t => /^(Soup|Salad|Sandwich|Pasta|Stew|Casserole|Smoothie|Cake|Cookie|Pie|Bread|Brownie|Fudge)$/.test(t))

// "Fudge Brownies" is a brownie: the last dish named in the title wins.
function guessType(title) {
  const words = title.toLowerCase().match(/[a-z]+/g) || []
  for (const word of words.reverse()) {
    const type = TYPES_IN_NAMES.find(t => [t, `${t}s`, `${t}es`].some(form => form.toLowerCase() === word))
    if (type) return type
  }
  return ''
}

function guessCuisine(value) {
  const text = asList(value).join(' ').toLowerCase()
  return CUISINES.find(c => c !== 'Other' && text.includes(c.toLowerCase())) || ''
}

export function readRecipeData(blocks) {
  for (const block of blocks) {
    try {
      const recipe = findRecipe(typeof block === 'string' ? JSON.parse(block) : block)
      if (!recipe) continue
      const title = plainText(recipe.name).slice(0, 120)
      return {
        title,
        description: plainText(recipe.description).slice(0, 500),
        image: readImage(recipe.image),
        ingredients: asList(recipe.recipeIngredient).map(plainText).filter(Boolean),
        steps: readSteps(recipe.recipeInstructions),
        category: guessCategory(recipe.recipeCategory, title),
        cuisine: guessCuisine(recipe.recipeCuisine),
        type: guessType(title),
      }
    } catch { /* this block isn't readable; try the next one */ }
  }
  return null
}

function readPage({ title, description, image }) {
  return {
    title: plainText(title).slice(0, 120),
    description: plainText(description).slice(0, 500),
    image: normalizeUrl(image),
  }
}

async function askHelper(url) {
  if (!FETCH_RECIPE_URL) return {}
  const res = await fetch(FETCH_RECIPE_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url: url.replace(/^http:/, 'https:') }),
    signal: AbortSignal.timeout(12000),
  })
  // 422 means the helper is working but the website refused it.
  if (!res.ok) return { answered: res.status === 422 }
  const found = await res.json()
  return { answered: true, page: readPage(found), recipe: readRecipeData(found.ld) }
}

async function askMicrolink(url, withRecipe) {
  const params = new URLSearchParams({ url })
  if (withRecipe) {
    params.set('data.ld.selectorAll', LD_SELECTOR)
    params.set('data.ld.attr', 'html')
  }
  const res = await fetch(`https://api.microlink.io?${params}`, { signal: AbortSignal.timeout(15000) })
  if (res.status === 429) return { limited: true }
  const body = await res.json()
  if (body.status !== 'success') return {}
  const { title, description, image, ld } = body.data
  return {
    page: readPage({ title, description, image: image?.url }),
    recipe: readRecipeData(asList(ld)),
  }
}

async function askAllOrigins(url) {
  const res = await fetch(`https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`, {
    signal: AbortSignal.timeout(12000),
  })
  if (!res.ok) return null
  const doc = new DOMParser().parseFromString(await res.text(), 'text/html')
  return readRecipeData([...doc.querySelectorAll(LD_SELECTOR)].map(s => s.textContent))
}

const EMPTY = { title: '', description: '', image: '', ingredients: [], steps: [], category: '', cuisine: '', type: '' }

// Never throws. `limited` means trying tomorrow could help: our helper couldn't be reached and
// the free service's daily allowance is used up.
export async function fetchRecipe(url) {
  const own = await askHelper(url).catch(() => ({}))
  if (own.recipe?.ingredients.length) return merge(own.page, own.recipe, false)

  const free = await askMicrolink(url, true).catch(() => ({}))
  if (free.recipe?.ingredients.length) return merge(free.page, free.recipe, false)

  const page = own.page || free.page
  const [recipe, basics] = await Promise.all([
    askAllOrigins(url).catch(() => null),
    free.limited && !page ? askMicrolink(url, false).catch(() => ({})) : {},
  ])
  return merge(page || basics.page, recipe || own.recipe || free.recipe, Boolean(free.limited && !own.answered))
}

function merge(page, recipe, limited) {
  const result = { ...EMPTY, ...page, limited }
  for (const [key, value] of Object.entries(recipe || {})) {
    if (value.length) result[key] = value
  }
  return result
}
