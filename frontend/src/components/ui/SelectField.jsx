import { useId } from 'react'

export default function SelectField({ label, children, className = '', ...props }) {
  const generatedId = useId()
  const id = props.id ?? generatedId

  return (
    <label className={`field ${className}`.trim()} htmlFor={id}>
      <span className="field-label">{label}</span>
      <select className="input select-input" id={id} {...props}>
        {children}
      </select>
    </label>
  )
}
