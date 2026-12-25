import { useEffect, useMemo, useState } from 'react'
import { RecipesContext } from '../hooks/useRecipes'
import { removeUnusedPhotos } from '../lib/photos'
import {
  isRecipesKey, loadDeleted, loadRecipes, mergeBackup, mergeRows, nextStamp, photosInUse, saveDeleted, saveRecipes, stampOf,
} from '../lib/storage'

export default function RecipesProvider({ children }) {
  const [recipes, setRecipes] = useState(loadRecipes)

  // Keep several open tabs in step with each other.
  useEffect(() => {
    const onStorage = e => { if (isRecipesKey(e.key)) setRecipes(loadRecipes()) }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  useEffect(() => {
    const used = photosInUse()
    if (used) removeUnusedPhotos(used).catch(() => {})
    // Asks the browser not to clear recipes when it runs low on space.
    navigator.storage?.persist?.().catch(() => {})
  }, [])

  const value = useMemo(() => {
    // Every change starts from what is stored now, and reports whether it was really saved.
    function commit(change) {
      const next = change(loadRecipes())
      const saved = saveRecipes(next)
      if (saved) setRecipes(next)
      return saved
    }

    // Puts recipes back after a delete, so online saving doesn't delete them again.
    function revive(list) {
      const deleted = loadDeleted()
      const revived = list.map(r => (deleted[r.id] ? { ...r, updatedAt: nextStamp(deleted[r.id]) } : r))
      return { revived, forget: () => saveDeleted(Object.fromEntries(Object.entries(deleted).filter(([id]) => !list.some(r => r.id === id)))) }
    }

    return {
      recipes,
      getRecipeById: id => recipes.find(r => r.id === id),
      addRecipe(recipe) {
        const now = new Date().toISOString()
        const added = { favorite: false, ...recipe, id: crypto.randomUUID(), createdAt: now, updatedAt: now }
        return commit(list => [added, ...list]) ? added.id : null
      },
      updateRecipe(id, updates) {
        return commit(list => list.map(r => (r.id === id ? { ...r, ...updates, updatedAt: nextStamp(stampOf(r)) } : r)))
      },
      deleteRecipe(id) {
        let stamp = ''
        const saved = commit(list => {
          stamp = nextStamp(stampOf(list.find(r => r.id === id) || {}))
          return list.filter(r => r.id !== id)
        })
        if (saved) saveDeleted({ ...loadDeleted(), [id]: stamp })
        return saved
      },
      undoDelete(recipe, index) {
        const { revived, forget } = revive([recipe])
        const saved = commit(list => [...list.filter(r => r.id !== recipe.id).toSpliced(index, 0, revived[0])])
        if (saved) forget()
        return saved
      },
      restoreBackup(incoming) {
        let result
        const { revived, forget } = revive(incoming)
        const saved = commit(list => {
          result = mergeBackup(list, revived)
          return result.merged
        })
        if (saved) forget()
        return saved ? result : null
      },
      // Changes that came from the family's online copy. Throws if they can't be saved here.
      applyRows(rows) {
        if (!rows.length) return
        const { list, deleted } = mergeRows(loadRecipes(), loadDeleted(), rows)
        if (!commit(() => list)) throw new Error('This device is full')
        saveDeleted(deleted)
      },
    }
  }, [recipes])

  return <RecipesContext value={value}>{children}</RecipesContext>
}
