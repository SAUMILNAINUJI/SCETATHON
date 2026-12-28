import { Leaf } from 'lucide-react'

export default function Brand({ compact = false, inverse = false }) {
  return (
    <span className={`brand ${inverse ? 'brand-inverse' : ''}`}>
      <span className="brand-mark"><Leaf size={19} strokeWidth={2.4} /></span>
      {!compact && (
        <span className="brand-copy">
          <strong>i-Swachh</strong>
          <span>SCET CAMPUS</span>
        </span>
      )}
    </span>
  )
}
