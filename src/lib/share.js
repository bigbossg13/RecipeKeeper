import { splitSteps } from './recipeText.js'

export function recipeText(recipe, ingredients = recipe.ingredients) {
  const steps = splitSteps(recipe.instructions)
  return [
    recipe.title,
    recipe.description,
    ingredients.length && ['Ingredients', ...ingredients.map(i => `- ${i}`)].join('\n'),
    steps.length && ['Steps', ...steps.map((step, i) => `${i + 1}. ${step}`)].join('\n'),
    recipe.url && `From: ${recipe.url}`,
  ].filter(Boolean).join('\n\n')
}

async function toFile(dataUrl, name) {
  const blob = await (await fetch(dataUrl)).blob()
  return new File([blob], name, { type: blob.type })
}

// Opens the phone's own share menu. Returns false when there isn't one, so the page can
// offer email and copy instead. Closing the menu without sending counts as handled.
export async function openShareMenu({ title, text, photos = [] }) {
  if (!navigator.share) return false
  const data = { title, text }
  if (photos.length) {
    try {
      const files = await Promise.all(photos.map((photo, i) => toFile(photo, `recipe-card-${i + 1}.jpg`)))
      if (navigator.canShare?.({ ...data, files })) data.files = files
    } catch { /* send the words without the pictures */ }
  }
  try {
    await navigator.share(data)
    return true
  } catch (error) {
    return error.name === 'AbortError'
  }
}

// Some mail programs cut off long links, so long texts are copied instead.
export function emailLink(title, text) {
  const link = `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(text.replace(/\n/g, '\r\n'))}`
  return link.length <= 1900 ? link : ''
}
