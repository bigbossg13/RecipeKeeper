import { useEffect, useState } from 'react'
import { getPhoto, onPhotoAdded } from '../lib/photos'

// One saved photo. `fallback` shows until it's loaded, or if it isn't on this device yet.
export default function CardPhoto({ id, alt, className, fallback = null }) {
  const [loaded, setLoaded] = useState({ id: '', image: '' })

  useEffect(() => {
    let current = true
    const load = () => getPhoto(id).then(image => { if (current && image) setLoaded({ id, image }) }).catch(() => {})
    load()
    const stop = onPhotoAdded(added => { if (added === id) load() })
    return () => { current = false; stop() }
  }, [id])

  return loaded.id === id ? <img src={loaded.image} alt={alt} className={className} /> : fallback
}
