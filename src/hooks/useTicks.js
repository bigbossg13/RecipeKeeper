import { useState } from 'react'

// Which ingredients are ticked off. Kept until the browser tab is closed, in case the
// phone locks mid-recipe, and shared between the recipe page and the cooking view.
const key = id => `recipekeeper_ticks_${id}`

export function useTicks(id) {
  const [ticked, setTicked] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem(key(id))) || [] } catch { return [] }
  })
  function save(next) {
    setTicked(next)
    try { sessionStorage.setItem(key(id), JSON.stringify(next)) } catch { /* just won't be remembered */ }
  }
  const setTick = (index, on) => save(on ? [...ticked, index] : ticked.filter(t => t !== index))
  return [ticked, setTick, () => save([])]
}
