// Saving online: keeps this device's recipes and photos in step with the family's copy.
// See README, "Online saving".
import { getPhoto, listPhotoIds, putPhoto } from './photos.js'
import { isUntouchedSample, loadDeleted, loadRecipes, stampOf } from './storage.js'

const KEY = 'recipekeeper_family'
const BATCH = 20

export class FamilyError extends Error {
  constructor(kind) {
    super(kind)
    this.kind = kind // 'offline', 'code', 'refused' or 'server'
  }
}

// Accepts the whole link as well as the code, and letters that are easy to mix up.
export function readFamilyCode(input) {
  const text = String(input || '').trim()
  const code = (text.includes('/join/') ? text.split('/join/')[1] : text)
    .toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1')
  return /^[0-9A-HJKMNP-TV-Z]{16}$/.test(code) ? code : ''
}

export const showCode = code => code.match(/.{4}/g).join('-')
export const familyLink = code => `${location.origin}${location.pathname}#/join/${showCode(code)}`

export function loadFamily() {
  try {
    const family = JSON.parse(localStorage.getItem(KEY))
    return family?.code ? { cursor: 0, sent: {}, photosSent: [], lastSaved: '', ...family } : null
  } catch {
    return null
  }
}

export function startFamily(code) {
  localStorage.setItem(KEY, JSON.stringify({ code }))
}

export function leaveFamily() {
  localStorage.removeItem(KEY)
}

export const isFamilyKey = key => key === KEY || key === null

// Says which version of a recipe the family's copy has.
const versionKey = (stamp, deleted) => (deleted ? `x${stamp}` : stamp)

export function pendingChanges(recipes, deleted, sent) {
  return [
    ...recipes.filter(r => !isUntouchedSample(r)).map(r => ({ id: r.id, stamp: stampOf(r), data: r })),
    ...Object.entries(deleted).map(([id, stamp]) => ({ id, stamp, deleted: true })),
  ].filter(c => sent[c.id] !== versionKey(c.stamp, c.deleted))
}

// `applyRows` saves the family's changes on this device, and throws if it can't.
// Returns how many recipes and photos couldn't be saved online.
export async function syncFamily(url, applyRows) {
  const family = loadFamily()
  if (!family) return null
  let refusedRecipes = 0
  let refusedPhotos = 0

  async function call(action, body) {
    let res
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, code: family.code, ...body }),
        signal: AbortSignal.timeout(45000),
      })
    } catch {
      throw new FamilyError('offline')
    }
    if (res.ok) return res.json()
    throw new FamilyError(res.status === 401 ? 'code' : res.status === 400 || res.status === 413 ? 'refused' : 'server')
  }

  function save() {
    // The family may have been changed or left in the meantime.
    if (loadFamily()?.code !== family.code) return false
    localStorage.setItem(KEY, JSON.stringify(family))
    return true
  }

  // Recipes first, so words are safe even if a photo is slow. Photos follow.
  const queue = pendingChanges(loadRecipes(), loadDeleted(), family.sent)
  const batches = []
  while (queue.length) batches.push(queue.splice(0, BATCH))
  if (!batches.length) batches.push([])

  let more = true
  while (batches.length || more) {
    const changes = batches.shift() || []
    let answer
    try {
      answer = await call('sync', { cursor: family.cursor, changes })
    } catch (error) {
      if (error.kind !== 'refused' || !changes.length) throw error
      // Find the recipe that isn't accepted, and carry on with the others.
      if (changes.length === 1) refusedRecipes++
      else batches.unshift(...changes.map(c => [c]))
      more = true
      continue
    }
    if (loadFamily()?.code !== family.code) return null
    // The family's copy was rebuilt from an older one: start again from the beginning.
    if (answer.latest < family.cursor) {
      Object.assign(family, { cursor: 0, sent: {}, photosSent: [] })
      save()
      return syncFamily(url, applyRows)
    }
    applyRows(answer.rows)
    for (const c of changes) if (answer.accepted.includes(c.id)) family.sent[c.id] = versionKey(c.stamp, c.deleted)
    for (const row of answer.rows) family.sent[row.id] = versionKey(row.stamp, row.deleted)
    family.cursor = answer.cursor
    more = answer.more
    if (!save()) return null
  }

  const wanted = new Set(loadRecipes().flatMap(r => r.photos))
  const here = await listPhotoIds()
  const sent = new Set(family.photosSent)
  for (const id of wanted) {
    if (here.has(id) && !sent.has(id)) {
      try {
        await call('putPhoto', { id, image: await getPhoto(id) })
        family.photosSent.push(id)
      } catch (error) {
        if (error.kind !== 'refused') throw error
        refusedPhotos++
      }
    } else if (!here.has(id)) {
      const { image } = await call('getPhoto', { id })
      if (image) {
        await putPhoto(id, image)
        family.photosSent.push(id)
      }
    }
    if (!save()) return null
  }

  family.lastSaved = new Date().toISOString()
  save()
  return { refusedRecipes, refusedPhotos }
}
