import { useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

// New pages open at the top; the Back button returns to where you were.
// Also moves keyboard and screen reader focus to the new page's content.
export function usePageChange(mainRef) {
  const { key, pathname } = useLocation()
  const navigationType = useNavigationType()
  const positions = useRef(new Map())
  const shownPath = useRef(pathname)

  useEffect(() => {
    window.history.scrollRestoration = 'manual'
  }, [])

  useLayoutEffect(() => {
    const seen = positions.current
    if (shownPath.current !== pathname) {
      shownPath.current = pathname
      window.scrollTo(0, navigationType === 'POP' ? seen.get(key) || 0 : 0)
      mainRef.current?.focus({ preventScroll: true })
    }
    const remember = () => seen.set(key, window.scrollY)
    remember()
    window.addEventListener('scroll', remember, { passive: true })
    return () => window.removeEventListener('scroll', remember)
  }, [key, pathname, navigationType, mainRef])
}
