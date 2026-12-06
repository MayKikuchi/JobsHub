import type { ButtonHTMLAttributes } from 'react'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>

// Presentational only: knows how to be a button, nothing about API calls or errors.
export function Button({ type = 'button', className, ...rest }: ButtonProps) {
  return <button type={type} className={['button', className].filter(Boolean).join(' ')} {...rest} />
}
