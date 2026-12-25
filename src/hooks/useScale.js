import { useState } from 'react'
import { scaleIngredient } from '../lib/scale'

const key = id => `recipekeeper_scale_${id}`

// How much of a recipe to make. Shared with the cooking view until the tab is closed.
export function useScale(id) {
  const [factor, setFactor] = useState(() => {
    try { return Number(sessionStorage.getItem(key(id))) || 1 } catch { return 1 }
  })
  function choose(next) {
    setFactor(next)
    try { sessionStorage.setItem(key(id), String(next)) } catch { /* just won't be remembered */ }
  }
  return { factor, choose, scale: lines => lines.map(line => scaleIngredient(line, factor)) }
}
