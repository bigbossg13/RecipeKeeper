import { useEffect, useMemo, useState } from 'react'
import { RecipesContext } from '../hooks/useRecipes'
import { isRecipesKey, loadRecipes, mergeBackup, saveRecipes } from '../lib/storage'

export default function RecipesProvider({ children }) {
  const [recipes, setRecipes] = useState(loadRecipes)

  // Keep several open tabs in step with each other.
  useEffect(() => {
    const onStorage = e => { if (isRecipesKey(e.key)) setRecipes(loadRecipes()) }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const value = useMemo(() => {
    // Every change starts from what is stored now, and reports whether it was really saved.
    function commit(change) {
      const next = change(loadRecipes())
      const saved = saveRecipes(next)
      if (saved) setRecipes(next)
      return saved
    }

    return {
      recipes,
      getRecipeById: id => recipes.find(r => r.id === id),
      addRecipe(recipe) {
        const now = new Date().toISOString()
        const added = { ...recipe, id: crypto.randomUUID(), createdAt: now, updatedAt: now }
        return commit(list => [added, ...list]) ? added.id : null
      },
      updateRecipe(id, updates) {
        const updatedAt = new Date().toISOString()
        return commit(list => list.map(r => (r.id === id ? { ...r, ...updates, updatedAt } : r)))
      },
      deleteRecipe: id => commit(list => list.filter(r => r.id !== id)),
      undoDelete: (recipe, index) => commit(list => list.toSpliced(index, 0, recipe)),
      restoreBackup(incoming) {
        let result
        const saved = commit(list => {
          result = mergeBackup(list, incoming)
          return result.merged
        })
        return saved ? result : null
      },
    }
  }, [recipes])

  return <RecipesContext value={value}>{children}</RecipesContext>
}
