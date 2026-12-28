import { useEffect, useState } from 'react'
import { api, getApiError } from '../../lib/api.js'

export default function TaskPhoto({ photo, label }) {
  const [imageUrl, setImageUrl] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    let objectUrl = ''
    api.get(photo.path, { responseType: 'blob' })
      .then(({ data }) => {
        if (!active) return
        objectUrl = URL.createObjectURL(data)
        setImageUrl(objectUrl)
      })
      .catch((requestError) => { if (active) setError(getApiError(requestError)) })
    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [photo.path])

  if (error) return <div className="task-photo-error" role="alert">{error}</div>
  if (!imageUrl) return <div className="task-photo-loading" role="status">Loading {label.toLowerCase()}…</div>
  return <a className="task-photo-link" href={imageUrl} target="_blank" rel="noreferrer" aria-label={`Open ${label} photo`}>
    <img src={imageUrl} alt={label} />
    <span>{label}</span>
  </a>
}
