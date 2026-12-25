import test from 'node:test'
import assert from 'node:assert/strict'

const store = new Map()
globalThis.localStorage = {
  getItem: k => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k),
}
const { splitIngredients, splitSteps, normalizeUrl } = await import('../src/lib/recipeText.js')
const { loadRecipes, mergeBackup, readBackup, recipesNotBackedUp } = await import('../src/lib/storage.js')
const { fetchRecipe } = await import('../src/lib/fetchRecipe.js')
const { SAMPLE_RECIPES } = await import('../src/data/sampleRecipes.js')

test('ingredients: one per line, bullets removed, amounts kept', () => {
  assert.deepEqual(splitIngredients('• 1 cup flour\n- 2 eggs\n\n½ tsp salt • butter'), ['1 cup flour', '2 eggs', '½ tsp salt', 'butter'])
})

test('steps: numbering removed, paragraphs split into sentences', () => {
  assert.deepEqual(splitSteps('1. Mix\nStep 2: Bake\nStep 3\nCool'), ['Mix', 'Bake', 'Cool'])
  assert.deepEqual(splitSteps('Bake at 350.5 degrees. Add 1 tsp. Salt it. Serve!'), ['Bake at 350.5 degrees.', 'Add 1 tsp. Salt it.', 'Serve!'])
  assert.deepEqual(splitSteps(''), [])
})

test('links: forgiving about https, strict about what is a web link', () => {
  assert.equal(normalizeUrl(' www.site.com/pie '), 'https://www.site.com/pie')
  for (const bad of ['', 'apple pie', 'javascript:alert(1)', 'data:text/html,x', 'pie']) assert.equal(normalizeUrl(bad), '')
})

test('unreadable storage is set aside, not overwritten', () => {
  store.set('recipekeeper_recipes', '{broken')
  assert.deepEqual(loadRecipes().map(r => r.id), SAMPLE_RECIPES.map(r => r.id))
  assert.equal(store.get('recipekeeper_recipes_damaged'), '{broken')
  store.clear()
})

test('restore adds missing recipes, keeps the newer version, and deletes nothing', () => {
  const old = { id: 'a', title: 'Pie', updatedAt: '2026-01-01' }
  const newer = { id: 'a', title: 'Better pie', updatedAt: '2026-02-01' }
  const only = { id: 'b', title: 'Only here' }
  assert.deepEqual(mergeBackup([old, only], [newer, { id: 'c', title: 'New' }]), { merged: [newer, only, { id: 'c', title: 'New' }], added: 1, updated: 1 })
  assert.deepEqual(mergeBackup([newer], [old]), { merged: [newer], added: 0, updated: 0 })
})

test('restore brings back an edited sample over an untouched one', () => {
  const edited = { ...SAMPLE_RECIPES[0], title: 'My pancakes' }
  const { merged, updated } = mergeBackup(SAMPLE_RECIPES, [edited])
  assert.equal(updated, 1)
  assert.equal(merged[0].title, 'My pancakes')
})

test('backup files are checked before use', () => {
  assert.equal(readBackup('hello'), null)
  assert.equal(readBackup('{"recipes":[]}'), null)
  assert.equal(readBackup('null'), null)
  const photo = 'data:image/jpeg;base64,AAAA'
  const { recipes: [recipe], photos } = readBackup(JSON.stringify({
    recipes: [{ id: 1, title: 'X', url: 'javascript:alert(1)', category: 'nope', photos: ['p1', '../x', 7] }, null, {}],
    photos: { p1: photo, p2: 'data:text/html;base64,AAAA', '../x': photo },
  }))
  assert.deepEqual(photos, [['p1', photo]])
  assert.deepEqual(recipe.photos, ['p1'])
  assert.equal(recipe.url, '')
  assert.equal(recipe.category, 'dinner')
  assert.deepEqual(recipe.ingredients, [])
  // Backups made before photos existed.
  assert.deepEqual(readBackup('[{"id":"a","title":"Old"}]').photos, [])
})

test('only your own recipes count as needing a backup', () => {
  assert.equal(recipesNotBackedUp(SAMPLE_RECIPES, '').length, 0)
  const mine = { id: 'm', title: 'Mine', createdAt: '2026-06-15' }
  assert.equal(recipesNotBackedUp([mine], '').length, 1)
  assert.equal(recipesNotBackedUp([mine], '2026-07-01T00:00:00Z').length, 0)
})

test('only blames the daily limit when our own helper is unreachable', async t => {
  const realFetch = globalThis.fetch
  t.after(() => { globalThis.fetch = realFetch })
  const withHelperStatus = status => {
    // No title: cleaning text needs the browser's DOMParser, which Node doesn't have.
    globalThis.fetch = async url => new Response('{"ld":[]}', {
      status: String(url).includes('/fetch-recipe') ? status : String(url).includes('microlink') ? 429 : 522,
    })
    return fetchRecipe('https://example.com/r')
  }
  assert.equal((await withHelperStatus(422)).limited, false)
  assert.equal((await withHelperStatus(200)).limited, false)
  assert.equal((await withHelperStatus(503)).limited, true)
})
