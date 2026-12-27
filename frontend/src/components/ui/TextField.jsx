import { useId } from 'react'

export default function TextField({ label, hint, className = '', ...props }) {
  const generatedId = useId()
  const id = props.id ?? generatedId

  return (
    <label className={`field ${className}`.trim()} htmlFor={id}>
      <span className="field-label">{label}</span>
      <input className="input" id={id} {...props} />
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}
