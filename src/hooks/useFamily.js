import { createContext, useContext } from 'react'

export const FamilyContext = createContext(null)

// Online saving: { available, code, status, lastSaved, refusedRecipes, refusedPhotos, join, leave, syncNow }
export function useFamily() {
  return useContext(FamilyContext)
}
