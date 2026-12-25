import { useState } from 'react'
import { useFamily } from '../hooks/useFamily'
import { familyLink, readFamilyCode } from '../lib/family'
import { countOf, formatWhen } from '../lib/recipeText'
import { openShareMenu } from '../lib/share'
import ShareDialog from './ShareDialog'
import styles from './FamilyCard.module.css'

const PROBLEMS = {
  offline: "There's no internet connection right now. Your recipes are safe here, and will be saved online later.",
  code: "Online saving doesn't recognize this family link any more. Ask for a new one.",
  server: "Online saving isn't working right now. Your recipes are safe here, and we'll keep trying.",
  refused: "Online saving isn't working right now. Your recipes are safe here, and we'll keep trying.",
  full: "This device's storage is full, so the newest family recipes can't be added here.",
}

export default function FamilyCard() {
  const { code } = useFamily()
  return (
    <section className={`card ${styles.card}`}>
      <h2>Save online with your family</h2>
      {code ? <Connected /> : <Connect />}
    </section>
  )
}

function Connect() {
  const { join } = useFamily()
  const [text, setText] = useState('')
  const [error, setError] = useState('')

  function handleSubmit(e) {
    e.preventDefault()
    const code = readFamilyCode(text)
    if (code) join(code)
    else setError("That isn't a whole family link. Copy it again and paste it here.")
  }

  return (
    <form onSubmit={handleSubmit} className={styles.card} noValidate>
      <p>
        Your recipes save themselves, and appear on every device in the family. Open the family link on this device, or
        paste it here.
      </p>
      <label htmlFor="family-link">Family link</label>
      <input
        id="family-link"
        type="text"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck="false"
        value={text}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'family-link-error' : undefined}
        onChange={e => { setText(e.target.value); setError('') }}
      />
      {error && <p id="family-link-error" className={styles.error}>{error}</p>}
      <button type="submit" className="btn btn-primary">Connect this device</button>
    </form>
  )
}

function Connected() {
  const { code, status, lastSaved, refusedRecipes, refusedPhotos, leave, syncNow } = useFamily()
  const [sharing, setSharing] = useState(false)
  const link = familyLink(code)
  const message = `Our family recipes: ${link}`

  async function handleShare() {
    if (!await openShareMenu({ title: 'Our family recipes', text: message })) setSharing(true)
  }

  function handleLeave() {
    if (confirm('Stop saving online from this device? The recipes here will stay.')) leave()
  }

  return (
    <>
      <p role="status" className={styles.status}>
        {PROBLEMS[status]
          || (status === 'saving' && !lastSaved ? 'Saving…' : lastSaved ? `Saved online ${formatWhen(lastSaved)}.` : 'Getting ready…')}
      </p>
      {refusedRecipes > 0 && <p className={styles.error}>{countOf(refusedRecipes, 'recipe')} couldn't be saved online. Please keep a backup file too.</p>}
      {refusedPhotos > 0 && <p className={styles.error}>{countOf(refusedPhotos, 'photo')} couldn't be saved online, because there's no more room. Please keep a backup file too.</p>}
      <p>Send the family link to your other devices, or to family. Anyone who has it can see and change these recipes.</p>
      <div className="button-row">
        <button type="button" className="btn btn-primary" onClick={handleShare}>Send the family link</button>
        <button type="button" className="btn btn-light" onClick={syncNow}>Save now</button>
        <button type="button" className="btn btn-light" onClick={handleLeave}>Disconnect</button>
      </div>
      {sharing && (
        <ShareDialog heading="Send the family link" title="Our family recipes" text={message} onClose={() => setSharing(false)} />
      )}
    </>
  )
}
