import { useEffect, useState } from 'react'
import { ToastContext } from '../hooks/useToast'
import styles from './ToastProvider.module.css'

export default function ToastProvider({ children }) {
  const [toast, setToast] = useState(null)

  // Plain messages fade on their own. Ones with a button (Undo) wait to be dismissed.
  useEffect(() => {
    if (!toast || toast.onAction) return
    const timer = setTimeout(() => setToast(null), 8000)
    return () => clearTimeout(timer)
  }, [toast])

  return (
    <ToastContext value={setToast}>
      {children}
      <div className={styles.region} role="status">
        {toast && (
          <div className={styles.toast}>
            <span className={styles.message}>{toast.message}</span>
            {toast.onAction && (
              <button
                type="button"
                className={styles.action}
                onClick={() => { toast.onAction(); setToast(null) }}
              >
                {toast.actionLabel}
              </button>
            )}
            <button type="button" className={styles.close} onClick={() => setToast(null)}>Close</button>
          </div>
        )}
      </div>
    </ToastContext>
  )
}
