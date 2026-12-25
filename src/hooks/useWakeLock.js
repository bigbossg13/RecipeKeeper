import { useEffect, useState } from 'react'

// Keeps the screen on while `active`. Returns whether it's really being kept on.
export function useWakeLock(active) {
  const [held, setHeld] = useState(false)

  useEffect(() => {
    if (!active || !navigator.wakeLock) return
    let lock = null
    let ended = false
    // The browser lets go whenever the page is hidden, so ask again on return.
    async function request() {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return
      try {
        lock = await navigator.wakeLock.request('screen')
        if (ended) { lock.release(); return }
        setHeld(true)
        lock.addEventListener('release', () => { if (!ended) setHeld(false) })
      } catch { /* low battery, or not allowed: the screen just dims as usual */ }
    }
    request()
    document.addEventListener('visibilitychange', request)
    return () => {
      ended = true
      document.removeEventListener('visibilitychange', request)
      lock?.release()
      setHeld(false)
    }
  }, [active])

  return held
}
