import { useRef, useState } from 'react'
import { savePhotoFile } from '../lib/photos'
import CardPhoto from './CardPhoto'
import styles from './PhotoPicker.module.css'

const MOST = 6

// `onChange` takes a function, as several photos can finish loading one after another.
export default function PhotoPicker({ photos, onChange }) {
  const input = useRef(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function handleFiles(e) {
    const files = [...e.target.files]
    e.target.value = '' // lets the same photo be chosen again
    if (!files.length) return
    setBusy(true)
    setMessage('Adding…')
    const room = MOST - photos.length
    let problem = files.length > room ? `A recipe can have up to ${MOST} photos.` : ''
    for (const file of files.slice(0, room)) {
      try {
        const id = await savePhotoFile(file)
        onChange(list => [...list, id])
      } catch (error) {
        problem = error.message
      }
    }
    setBusy(false)
    setMessage(problem || 'Photo added. Remember to save the recipe.')
  }

  return (
    <div className={styles.picker}>
      {photos.length > 0 && (
        <ul className={styles.list}>
          {photos.map((id, i) => (
            <li key={id}>
              <CardPhoto id={id} alt={`Recipe card photo ${i + 1}`} className={styles.image} fallback={<span className={styles.blank} />} />
              <button
                type="button"
                className="btn btn-light"
                aria-label={`Remove photo ${i + 1}`}
                onClick={() => { onChange(list => list.filter(p => p !== id)); setMessage('Photo removed.') }}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <input ref={input} type="file" accept="image/*" multiple hidden aria-label="Photo of the recipe card" onChange={handleFiles} />
      {photos.length < MOST && (
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => input.current.click()}>
          <span aria-hidden="true">📷</span> {photos.length ? 'Add another photo' : 'Add a photo'}
        </button>
      )}
      <p role="status" className={styles.message}>{message}</p>
    </div>
  )
}
