import TextField from '@mui/material/TextField'
import { useState } from 'react'

// Edit structured data as JSON. Calls onValid with the parsed value whenever the text is valid.
export function JsonEditor<T>({
  value,
  onValid,
  label,
}: {
  value: T
  onValid: (value: T) => void
  label: string
}) {
  const [text, setText] = useState(() => JSON.stringify(value, null, 2))
  const [invalid, setInvalid] = useState(false)

  return (
    <TextField
      label={label}
      multiline
      minRows={12}
      maxRows={30}
      value={text}
      error={invalid}
      helperText={invalid ? 'Invalid JSON' : 'Edit the fields directly; keep the structure.'}
      onChange={(e) => {
        setText(e.target.value)
        try {
          onValid(JSON.parse(e.target.value) as T)
          setInvalid(false)
        } catch {
          setInvalid(true)
        }
      }}
      slotProps={{ htmlInput: { style: { fontFamily: 'monospace', fontSize: 13 } } }}
      fullWidth
    />
  )
}
