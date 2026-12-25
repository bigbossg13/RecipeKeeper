import test from 'node:test'
import assert from 'node:assert/strict'

let store = new Map()
globalThis.localStorage = {
  getItem: k => store.get(k) ?? null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k),
}
const { scaleIngredient, canScale } = await import('../src/lib/scale.js')
const { mergeRows, nextStamp } = await import('../src/lib/storage.js')
const { pendingChanges, readFamilyCode, showCode } = await import('../src/lib/family.js')
const { groupByRecipe, shoppingText } = await import('../src/lib/shopping.js')
const { emailLink, recipeText } = await import('../src/lib/share.js')

const eachScales = (factor, pairs) => {
  for (const [line, expected] of Object.entries(pairs)) assert.equal(scaleIngredient(line, factor), expected)
}

test('doubling changes amounts, in every usual way of writing them', () => {
  eachScales(2, {
    '1 cup flour': '2 cups flour',
    '1/3 cup oil': '⅔ cup oil',
    '1 1/2 cups milk': '3 cups milk',
    '1½ cups milk': '3 cups milk',
    '2 and 1/4 cups (281g) flour': '4½ cups (562g) flour',
    '1-1/2 cups sugar': '3 cups sugar',
    '2–3 cloves garlic': '4–6 cloves garlic',
    '1 to 2 tsp salt': '2 to 4 tsp salt',
    '1 lb 2 oz beef': '2 lb 4 oz beef',
    '1 cup plus 2 tablespoons sugar': '2 cups plus 4 tablespoons sugar',
    '1.5 lb / 750 g chicken': '3 lb / 1500 g chicken',
    '1 large egg': '2 large eggs',
    '2 x 400g cans tomatoes': '4 x 400g cans tomatoes',
  })
})

test('halving gives fractions a measuring cup has', () => {
  eachScales(0.5, { '3/4 cup oil': '⅜ cup oil', '1 1/2 cups milk': '¾ cup milk', '5 tbsp butter': '2½ tbsp butter', '2 eggs': '1 egg', '75g sugar': '38g sugar' })
})

test('sizes are not amounts', () => {
  eachScales(2, {
    '1 (14 oz) can tomatoes': '2 (14 oz) cans tomatoes',
    '1 can (14 oz) beans': '2 cans (14 oz) beans',
    '9-inch pie crust': '9-inch pie crust',
    '2% milk': '2% milk',
    '80/20 ground beef': '80/20 ground beef',
    'a pinch of salt': 'a pinch of salt',
  })
  assert.equal(canScale(['Garlic', 'salt to taste']), false)
})

const at = (id, title, updatedAt) => ({ id, title, updatedAt, category: 'dinner', photos: [] })
const row = r => ({ id: r.id, stamp: r.updatedAt, deleted: false, data: r })

test('the newest version wins, whichever device it came from', () => {
  const here = [at('a', 'Mine', '2026-02'), at('b', 'Old', '2026-01')]
  const { list } = mergeRows(here, {}, [row(at('a', 'Theirs', '2026-01')), row(at('b', 'New', '2026-02')), row(at('c', 'Added', '2026-01'))])
  assert.deepEqual(Object.fromEntries(list.map(r => [r.id, r.title])), { a: 'Mine', b: 'New', c: 'Added' })
})

test('a delete travels, but an edit made after it brings the recipe back', () => {
  const gone = mergeRows([at('a', 'Pie', '2026-01')], {}, [{ id: 'a', stamp: '2026-02', deleted: true, data: null }])
  assert.deepEqual(gone, { list: [], deleted: { a: '2026-02' } })
  assert.equal(mergeRows([], gone.deleted, [row(at('a', 'Old copy', '2026-01'))]).list.length, 0)
  const back = mergeRows([], gone.deleted, [row(at('a', 'Back', '2026-03'))])
  assert.equal(back.list[0].title, 'Back')
  assert.deepEqual(back.deleted, {})
})

test('a new edit is always newer, even if the clock is slow', () => {
  assert.ok(nextStamp('2099-01-01T00:00:00.000Z') > '2099-01-01T00:00:00.000Z')
  assert.ok(nextStamp('') > '2026')
})

test('only new changes are sent, and never the untouched examples', () => {
  const a = at('a', 'A', '2026-01')
  assert.deepEqual(pendingChanges([a, at('b', 'B', '2026-01')], { c: '2026-01' }, { a: '2026-01' }).map(c => c.id), ['b', 'c'])
  assert.deepEqual(pendingChanges([], { c: '2026-01' }, { c: 'x2026-01' }), [])
})

test('family links are read however they are pasted', () => {
  const code = '2KRD8SRHKCD6CHG0'
  for (const text of [showCode(code), `https://bigbossg13.github.io/RecipeKeeper/#/join/${showCode(code)}`, ' 2krd 8srh kcd6 chgo ']) {
    assert.equal(readFamilyCode(text), code)
  }
  for (const text of ['', 'hello', 'https://example.com', '2KRD-8SRH']) assert.equal(readFamilyCode(text), '')
})

test('the shopping list is sent without what is already bought', () => {
  const items = [
    { id: '1', text: 'Foil', from: '', done: false },
    { id: '2', text: '2 eggs', from: 'Cake', done: false },
    { id: '3', text: 'Sugar', from: 'Cake', done: true },
  ]
  assert.deepEqual(groupByRecipe(items).map(([from]) => from), ['Cake', ''])
  assert.equal(shoppingText(items), 'Shopping list\n\nCake:\n- 2 eggs\n\nOther things:\n- Foil')
})

test('a recipe is sent as plain words', () => {
  const recipe = { title: 'Toast', description: '', ingredients: ['1 slice bread'], instructions: 'Toast it\nEat it', url: '' }
  assert.equal(recipeText(recipe), 'Toast\n\nIngredients\n- 1 slice bread\n\nSteps\n1. Toast it\n2. Eat it')
  assert.match(emailLink('Toast & jam', 'a\nb'), /^mailto:\?subject=Toast%20%26%20jam&body=a%0D%0Ab$/)
  assert.equal(emailLink('Long', 'x'.repeat(3000)), '')
})
