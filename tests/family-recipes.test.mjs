// Checks the family-recipes function against a real database. Skipped unless both are set:
//   FAMILY_URL   where the function is running, such as http://localhost:8000
//   FAMILY_CODES two codes made by supabase/family-recipes.sql, separated by a comma
import test from 'node:test'
import assert from 'node:assert/strict'

const url = process.env.FAMILY_URL
const [code, otherCode] = (process.env.FAMILY_CODES || '').split(',')
const options = { skip: !url || !otherCode }

// Each run counts as a new visitor, so running it often doesn't reach the limit.
const headers = { 'x-forwarded-for': crypto.randomUUID() }

const ask = async (action, body = {}, as = code) => {
  const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify({ action, code: as, ...body }) })
  return { status: res.status, ...await res.json() }
}
const id = () => crypto.randomUUID()
const recipe = (recipeId, title, stamp) => ({ id: recipeId, stamp, data: { id: recipeId, title, updatedAt: stamp } })
const everything = async as => {
  const rows = new Map()
  let cursor = 0, more = true
  while (more) {
    const res = await ask('sync', { cursor, changes: [] }, as)
    for (const row of res.rows) rows.set(row.id, row)
    ;({ cursor, more } = res)
  }
  return rows
}

// Where the list ends now, so a test only sees its own changes.
const latest = async () => {
  let res = { cursor: 0, more: true }
  while (res.more) res = await ask('sync', { cursor: res.cursor, changes: [] })
  return res.cursor
}

test('needs a real family code', options, async () => {
  for (const bad of ['', 'ABC', 'A'.repeat(16), null, { $ne: 1 }, "' or 1=1 --"]) {
    assert.equal((await ask('sync', { changes: [] }, bad)).status, 401)
  }
  assert.equal((await fetch(url, { headers })).status, 405)
  assert.equal((await ask('constructor')).status, 400)
})

test('a recipe reaches another device, and the newest version wins', options, async () => {
  const a = id()
  const first = await ask('sync', { cursor: await latest(), changes: [recipe(a, 'Fudge "½" 🍫', '2026-01-02')] })
  assert.deepEqual(first.accepted, [a])
  assert.equal((await everything()).get(a).data.title, 'Fudge "½" 🍫')

  const old = await ask('sync', { cursor: first.cursor, changes: [recipe(a, 'Older', '2026-01-01')] })
  assert.deepEqual(old.accepted, [])
  assert.equal(old.rows.find(r => r.id === a).data.title, 'Fudge "½" 🍫')

  const next = await ask('sync', { cursor: old.cursor, changes: [recipe(a, 'Newer', '2026-01-03')] })
  assert.deepEqual(next.accepted, [a])
  const seen = await ask('sync', { cursor: old.cursor, changes: [] })
  assert.deepEqual(seen.rows.map(r => r.data.title), ['Newer'])
  assert.equal((await ask('sync', { cursor: seen.cursor, changes: [] })).rows.length, 0)
})

test('a deleted recipe is deleted everywhere', options, async () => {
  const a = id()
  await ask('sync', { changes: [recipe(a, 'Gone soon', '2026-01-02')] })
  await ask('sync', { changes: [{ id: a, stamp: '2026-01-03', deleted: true }] })
  const row = (await everything()).get(a)
  assert.equal(row.deleted, true)
  assert.equal(row.data, null)
})

test('changes made at the same moment all arrive', options, async () => {
  const { cursor } = await ask('sync', { changes: [] })
  let from = cursor
  const ids = Array.from({ length: 30 }, id)
  const seen = new Set()
  const read = async () => {
    const res = await ask('sync', { cursor: from, changes: [] })
    from = Math.max(from, res.cursor)
    res.rows.forEach(r => seen.add(r.id))
    return res.more
  }
  while (await read());
  await Promise.all([...ids.map(i => ask('sync', { cursor, changes: [recipe(i, 'x', '2026')] })), read(), read(), read()])
  while (await read());
  assert.deepEqual(ids.filter(i => !seen.has(i)), [])
})

test('long lists arrive in pages', options, async () => {
  const ids = Array.from({ length: 450 }, id)
  for (let i = 0; i < 450; i += 90) await ask('sync', { changes: ids.slice(i, i + 90).map(n => recipe(n, 'x', '2026')) })
  const all = await everything()
  assert.ok(ids.every(i => all.has(i)))
})

test('photos come back exactly as sent, and only to their own family', options, async () => {
  const photo = id()
  const image = `data:image/jpeg;base64,${Buffer.from(crypto.getRandomValues(new Uint8Array(60000))).toString('base64')}`
  assert.equal((await ask('putPhoto', { id: photo, image })).status, 200)
  assert.equal((await ask('getPhoto', { id: photo })).image, image)
  assert.equal((await ask('getPhoto', { id: photo }, otherCode)).image, null)
  assert.equal((await ask('putPhoto', { id: id(), image: 'data:text/html;base64,PGI+' })).status, 400)
  assert.equal((await ask('putPhoto', { id: id(), image: `data:image/png;base64,${'A'.repeat(2_100_000)}` })).status, 413)
})

test('families never see each other', options, async () => {
  const a = id()
  await ask('sync', { changes: [recipe(a, 'Ours', '2026')] })
  assert.ok(!(await everything(otherCode)).has(a))
  await ask('sync', { changes: [recipe(a, 'Theirs', '2027')] }, otherCode)
  assert.equal((await everything()).get(a).data.title, 'Ours')
})

test('refuses recipes it cannot store safely', options, async () => {
  assert.equal((await ask('sync', { changes: [{ id: '../x', stamp: '1' }] })).status, 400)
  assert.equal((await ask('sync', { changes: [recipe(id(), 'x'.repeat(100_001), '1')] })).status, 413)
  assert.equal((await ask('sync', { changes: Array.from({ length: 101 }, () => recipe(id(), 'x', '1')) })).status, 413)
})

test('one visitor cannot flood it', options, async () => {
  const flood = { method: 'POST', headers: { 'x-forwarded-for': crypto.randomUUID() }, body: '{}' }
  const statuses = await Promise.all(Array.from({ length: 260 }, () => fetch(url, flood).then(res => res.status)))
  assert.equal(statuses.filter(s => s === 429).length, 20)
})
