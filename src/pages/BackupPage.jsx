import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import FamilyCard from '../components/FamilyCard'
import { useFamily } from '../hooks/useFamily'
import { useRecipes } from '../hooks/useRecipes'
import { usePageTitle } from '../hooks/usePageTitle'
import { countOf, formatDate } from '../lib/recipeText'
import { putPhoto } from '../lib/photos'
import { downloadBackup, lastBackupDate, readBackup } from '../lib/storage'
import styles from './BackupPage.module.css'

export default function BackupPage() {
  const { recipes, restoreBackup } = useRecipes()
  const { available, code } = useFamily()
  const [lastBackup, setLastBackup] = useState(lastBackupDate)
  const [saveMessage, setSaveMessage] = useState('')
  const [restoreMessage, setRestoreMessage] = useState('')
  const fileInput = useRef(null)
  usePageTitle('Backups')

  async function handleDownload() {
    const { savedAt, missing } = await downloadBackup(recipes)
    setLastBackup(savedAt)
    setSaveMessage(
      `Done. Look in your Downloads for a file starting with “my-recipes”. It holds ${countOf(recipes.length, 'recipe')}.`
      + (missing ? ` ${countOf(missing, 'photo')} couldn't be included.` : ''),
    )
  }

  async function handleFile(e) {
    const file = e.target.files[0]
    e.target.value = '' // lets the same file be chosen again
    if (!file) return
    const backup = readBackup(await file.text().catch(() => ''))
    if (!backup) {
      setRestoreMessage("That file isn't a recipe backup. Look for one starting with “my-recipes”.")
      return
    }
    try {
      for (const [id, image] of backup.photos) await putPhoto(id, image)
    } catch {
      setRestoreMessage("The photos couldn't be saved because this device's storage is full or turned off. Nothing was changed.")
      return
    }
    const result = restoreBackup(backup.recipes)
    if (!result) {
      setRestoreMessage("The recipes couldn't be saved because this browser's storage is full or turned off. Nothing was changed.")
    } else if (result.added || result.updated) {
      const parts = [
        result.added && `${countOf(result.added, 'recipe')} added`,
        result.updated && `${countOf(result.updated, 'recipe')} updated`,
      ].filter(Boolean)
      setRestoreMessage(`Done: ${parts.join(' and ')}.`)
    } else {
      setRestoreMessage('Everything in that backup is already here.')
    }
  }

  return (
    <>
      <div className="banner">
        <div className="container">
          <Link to="/" className="back-link">← Home</Link>
          <h1>Keep Your Recipes Safe</h1>
        </div>
      </div>

      <div className={`container ${styles.body}`}>
        <p>
          {code
            ? 'Your recipes are saved online as well as on this device. You can still keep a copy in a file if you like.'
            : "Your recipes are kept only in this browser, on this device. If it's cleared or lost, they go with it. A backup is a copy you can keep somewhere else."}
        </p>

        {available && <FamilyCard />}

        <section className={`card ${styles.section}`}>
          <h2>Save a backup</h2>
          <p>Email the file to yourself or a family member so there's a copy off this device.</p>
          <p className={styles.last}>Last backup: {lastBackup ? formatDate(lastBackup) : 'none yet'}</p>
          <button type="button" className="btn btn-primary" onClick={handleDownload}>Save a backup</button>
          <p role="status" className={styles.message}>{saveMessage}</p>
        </section>

        <section className={`card ${styles.section}`}>
          <h2>Bring recipes back</h2>
          <p>Use a backup file here, or on a new phone or computer. Nothing already here is deleted.</p>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            hidden
            aria-label="Backup file"
            onChange={handleFile}
          />
          <button type="button" className="btn btn-light" onClick={() => fileInput.current.click()}>
            Choose a backup file
          </button>
          <p role="status" className={styles.message}>{restoreMessage}</p>
        </section>
      </div>
    </>
  )
}
