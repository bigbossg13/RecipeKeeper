import { useEffect, useMemo, useState } from 'react'
import { ShoppingContext } from '../hooks/useShopping'
import { isShoppingKey, loadShopping, newItems, saveShopping } from '../lib/shopping'

export default function ShoppingProvider({ children }) {
  const [items, setItems] = useState(loadShopping)

  useEffect(() => {
    const onStorage = e => { if (isShoppingKey(e.key)) setItems(loadShopping()) }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const value = useMemo(() => {
    function commit(change) {
      const next = change(loadShopping())
      const saved = saveShopping(next)
      if (saved) setItems(next)
      return saved
    }
    return {
      items,
      add: (lines, from) => commit(list => [...list, ...newItems(lines, from)]),
      setDone: (id, done) => commit(list => list.map(i => (i.id === id ? { ...i, done } : i))),
      removeDone: () => commit(list => list.filter(i => !i.done)),
      replaceAll: next => commit(() => next),
    }
  }, [items])

  return <ShoppingContext value={value}>{children}</ShoppingContext>
}
