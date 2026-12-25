import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useFamily } from '../hooks/useFamily'
import { usePageTitle } from '../hooks/usePageTitle'
import { useToast } from '../hooks/useToast'
import { readFamilyCode } from '../lib/family'

// Opened from the family link. Asks first, because it shares what's on this device.
export default function JoinPage({ code }) {
  const { available, code: current, join } = useFamily()
  const navigate = useNavigate()
  const showToast = useToast()
  const [busy, setBusy] = useState(false)
  const wanted = readFamilyCode(code)
  usePageTitle('Family recipes')

  if (!available || !wanted) {
    return (
      <div className="container message-page">
        <h1>{available ? "That link isn't complete" : "Family recipes aren't ready yet"}</h1>
        <p>{available ? 'Ask for the link again, and open the whole thing.' : 'Please try this link again later.'}</p>
        <Link to="/" className="btn btn-primary">Go to the home page</Link>
      </div>
    )
  }

  if (current === wanted && !busy) {
    return (
      <div className="container message-page">
        <h1>This device is already connected</h1>
        <p>Your family's recipes are here.</p>
        <Link to="/recipes" className="btn btn-primary">See all recipes</Link>
      </div>
    )
  }

  async function handleJoin() {
    setBusy(true)
    const connected = await join(wanted)
    // If it didn't work, that page says why.
    navigate('/backup', { replace: true })
    if (connected) showToast({ message: 'This device is connected to your family’s recipes.' })
  }

  return (
    <div className="container message-page">
      <h1>Share recipes with your family?</h1>
      <p>
        Your family's recipes will appear on this device, and the ones here will be saved online for the family to see.
        Nothing is deleted.
      </p>
      {current && <p>This device will stop using the family link it has now.</p>}
      <button type="button" className="btn btn-primary" disabled={busy} onClick={handleJoin}>
        {busy ? 'Connecting…' : 'Yes, connect this device'}
      </button>
      <Link to="/" className="btn btn-light">Not now</Link>
    </div>
  )
}
