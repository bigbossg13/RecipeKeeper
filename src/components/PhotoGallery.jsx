import { useState } from 'react'
import { useWakeLock } from '../hooks/useWakeLock'
import CardPhoto from './CardPhoto'
import Dialog from './Dialog'
import styles from './PhotoGallery.module.css'

// The photos of a recipe card. Tapping one fills the screen, so the writing can be read.
export default function PhotoGallery({ photos, title }) {
  const [open, setOpen] = useState(null)
  const [large, setLarge] = useState(false)
  useWakeLock(open !== null)
  const nameOf = i => (photos.length > 1 ? `Recipe card photo ${i + 1} of ${photos.length}` : 'Recipe card photo')

  return (
    <div className={styles.gallery}>
      {photos.map((id, i) => (
        <button key={id} type="button" className={styles.photo} onClick={() => { setLarge(false); setOpen(i) }}>
          <CardPhoto
            id={id}
            alt={`${nameOf(i)} for ${title}`}
            className={styles.image}
            fallback={<span className={styles.missing}>This photo isn't on this device yet.</span>}
          />
          <span className={styles.caption}>Tap to make it bigger</span>
        </button>
      ))}
      {open !== null && (
        <Dialog wide title={nameOf(open)} onClose={() => setOpen(null)}>
          <div className={styles.viewer} tabIndex={0} role="group" aria-label="Photo">
            <CardPhoto id={photos[open]} alt={`${nameOf(open)} for ${title}`} className={large ? styles.large : styles.fit} />
          </div>
          <button type="button" className="btn btn-primary" onClick={() => setLarge(!large)}>
            {large ? 'Make it smaller' : 'Make it bigger'}
          </button>
        </Dialog>
      )}
    </div>
  )
}
