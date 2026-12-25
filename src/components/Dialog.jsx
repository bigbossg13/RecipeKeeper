import { useEffect, useId, useRef } from 'react'
import styles from './Dialog.module.css'

// A window over the page. The browser handles focus, Escape and reading order.
export default function Dialog({ title, onClose, wide = false, children }) {
  const ref = useRef(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog.open) dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className={`${styles.dialog} ${wide ? styles.wide : ''}`}
      aria-labelledby={titleId}
      onCancel={e => { if (e.target === ref.current) { e.preventDefault(); onClose() } }}
      onClick={e => { if (e.target === ref.current) onClose() }}
    >
      <div className={styles.inside}>
        <div className={styles.head}>
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="btn btn-light" onClick={onClose}>Close</button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
