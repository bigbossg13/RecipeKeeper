import { createContext, useContext } from 'react'

export const RecipesContext = createContext(null)

export function useRecipes() {
  return useContext(RecipesContext)
}
