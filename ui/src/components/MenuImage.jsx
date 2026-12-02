import { useState } from 'react'

function resolveSrc(src) {
  if (!src || /^(https?:|data:|blob:)/i.test(src)) return src
  const base = import.meta.env.BASE_URL || '/'
  return `${base}${String(src).replace(/^\/+/, '')}`
}

export default function MenuImage({ src, alt }) {
  const [failed, setFailed] = useState(false)
  const imageSrc = resolveSrc(src)

  if (!imageSrc || failed) {
    return (
      <div className="menu-image menu-image-fallback" role="img" aria-label={alt}>
        <span>GOPASTA</span>
      </div>
    )
  }

  return <img className="menu-image" src={imageSrc} alt={alt} onError={() => setFailed(true)} />
}
