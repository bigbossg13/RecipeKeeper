import { createContext, useContext } from 'react'

export const ShoppingContext = createContext(null)

// The shopping list: { items, add, setDone, removeDone, replaceAll }
export function useShopping() {
  return useContext(ShoppingContext)
}
