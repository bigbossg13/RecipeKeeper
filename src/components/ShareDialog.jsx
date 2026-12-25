import { useState } from 'react'
import { emailLink } from '../lib/share'
import Dialog from './Dialog'

// For computers without a share menu of their own.
export default function ShareDialog({ heading, title, text, onClose }) {
  const [message, setMessage] = useState('')
  const email = emailLink(title, text)

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setMessage('Copied. Now paste it into an email or a message.')
    } catch {
      setMessage("Copying didn't work. Select the words below and copy them instead.")
    }
  }

  return (
    <Dialog title={heading} onClose={onClose}>
      <div className="button-row">
        {email && <a href={email} className="btn btn-primary">Email it</a>}
        <button type="button" className={email ? 'btn btn-light' : 'btn btn-primary'} onClick={copy}>Copy the words</button>
      </div>
      <p role="status"><strong>{message}</strong></p>
      <textarea readOnly rows={9} value={text} aria-label="What will be sent" className="text-preview" />
    </Dialog>
  )
}
