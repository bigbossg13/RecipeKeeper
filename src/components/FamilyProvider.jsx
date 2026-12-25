import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FAMILY_RECIPES_URL } from '../config'
import { FamilyContext } from '../hooks/useFamily'
import { useRecipes } from '../hooks/useRecipes'
import { isFamilyKey, leaveFamily, loadFamily, startFamily, syncFamily } from '../lib/family'

const AFTER_CHANGE = 1500
const WHILE_OPEN = 2 * 60 * 1000

// Saves online after every change, and picks up the family's changes while the site is open.
export default function FamilyProvider({ children }) {
  const { recipes, applyRows } = useRecipes()
  const [family, setFamily] = useState(() => (FAMILY_RECIPES_URL ? loadFamily() : null))
  const [status, setStatus] = useState('idle') // idle, saving, saved, offline, code, server, full
  const [refused, setRefused] = useState({ refusedRecipes: 0, refusedPhotos: 0 })
  const running = useRef(null)
  const again = useRef(false)
  const apply = useRef(applyRows)
  useEffect(() => { apply.current = applyRows })
  const code = family?.code

  const syncNow = useCallback(() => {
    if (!FAMILY_RECIPES_URL || !loadFamily()) return Promise.resolve()
    if (running.current) {
      again.current = true
      return running.current
    }
    async function run() {
      setStatus('saving')
      do {
        again.current = false
        try {
          const result = await syncFamily(FAMILY_RECIPES_URL, rows => apply.current(rows))
          if (result) setRefused(result)
          setStatus(result ? 'saved' : 'idle')
        } catch (error) {
          setStatus(error.kind || 'full')
          again.current = false
        }
      } while (again.current)
      setFamily(loadFamily())
      running.current = null
    }
    running.current = run()
    return running.current
  }, [])

  // `recipes` is here so that each change is saved shortly after it's made.
  useEffect(() => {
    if (!code) return
    const timer = setTimeout(syncNow, AFTER_CHANGE)
    return () => clearTimeout(timer)
  }, [code, recipes, syncNow])

  useEffect(() => {
    if (!code) return
    const whenVisible = () => { if (document.visibilityState === 'visible') syncNow() }
    const timer = setInterval(whenVisible, WHILE_OPEN)
    window.addEventListener('online', syncNow)
    document.addEventListener('visibilitychange', whenVisible)
    return () => {
      clearInterval(timer)
      window.removeEventListener('online', syncNow)
      document.removeEventListener('visibilitychange', whenVisible)
    }
  }, [code, syncNow])

  useEffect(() => {
    const onStorage = e => { if (FAMILY_RECIPES_URL && isFamilyKey(e.key)) setFamily(loadFamily()) }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const value = useMemo(() => ({
    available: Boolean(FAMILY_RECIPES_URL),
    code,
    status,
    lastSaved: family?.lastSaved || '',
    ...refused,
    // Resolves to whether it worked.
    async join(newCode) {
      if (loadFamily()?.code !== newCode) startFamily(newCode)
      setFamily(loadFamily())
      await syncNow()
      return Boolean(loadFamily()?.lastSaved)
    },
    leave() {
      leaveFamily()
      setFamily(null)
      setStatus('idle')
    },
    syncNow,
  }), [code, status, family, refused, syncNow])

  return <FamilyContext value={value}>{children}</FamilyContext>
}
