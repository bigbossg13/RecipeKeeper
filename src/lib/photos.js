// Photos of recipe cards. They're too big for localStorage, so they live in IndexedDB
// as data URLs, and recipes refer to them by id.
const DB_NAME = 'recipekeeper'
const STORE = 'photos'
const MAX_SIDE = 1600 // enough to read handwriting when zoomed in
const DAY = 24 * 60 * 60 * 1000

let opening = null

function openDb() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' })
    request.onsuccess = () => {
      const db = request.result
      db.onclose = () => { opening = null }
      db.onversionchange = () => { db.close(); opening = null }
      resolve(db)
    }
    request.onerror = () => reject(request.error)
  }).catch(error => {
    opening = null
    throw error
  })
  return opening
}

async function withStore(mode, run) {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const request = run(tx.objectStore(STORE))
    tx.oncomplete = () => resolve(request?.result)
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

// Pages showing a photo that hasn't arrived yet are told when it does.
const listeners = new Set()
export function onPhotoAdded(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const isPhotoData = value =>
  typeof value === 'string' && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(value)

export async function putPhoto(id, image) {
  if (!isPhotoData(image)) throw new Error('Not a photo')
  await withStore('readwrite', store => store.put({ id, image, addedAt: Date.now() }))
  listeners.forEach(listener => listener(id))
}

export async function getPhoto(id) {
  return (await withStore('readonly', store => store.get(id)))?.image || null
}

export async function listPhotoIds() {
  return new Set(await withStore('readonly', store => store.getAllKeys()))
}

// Throws an error with a message that can be shown as it is.
export async function savePhotoFile(file) {
  const image = await shrink(file).catch(() => {
    throw new Error("That file couldn't be opened as a photo. Try a different one, or take a new picture.")
  })
  const id = crypto.randomUUID()
  await putPhoto(id, image).catch(() => {
    throw new Error("The photo couldn't be saved because this device's storage is full or turned off.")
  })
  return id
}

async function shrink(file) {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
    const context = canvas.getContext('2d')
    context.fillStyle = 'white'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(img, 0, 0, canvas.width, canvas.height)
    const image = canvas.toDataURL('image/jpeg', 0.78)
    if (!isPhotoData(image)) throw new Error('Empty photo')
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}

// Clears photos no recipe or unfinished draft uses. New ones are left alone for a day.
export async function removeUnusedPhotos(usedIds) {
  const cutoff = Date.now() - DAY
  await withStore('readwrite', store => {
    const request = store.openCursor()
    request.onsuccess = () => {
      const cursor = request.result
      if (!cursor) return
      if (!usedIds.has(cursor.value.id) && cursor.value.addedAt < cutoff) cursor.delete()
      cursor.continue()
    }
  })
}
