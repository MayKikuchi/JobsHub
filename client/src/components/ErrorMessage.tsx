import Alert from '@mui/material/Alert'

import { DEFAULT_ERROR_MESSAGE } from '../messages'

type ErrorMessageProps = {
  message?: string
}

// Page/action-level error. The parent decides when to show it and (later) which message.
// MUI Alert renders with role="alert" so screen readers announce it.
// (Form field errors use TextField's `error` + `helperText` instead.)
export function ErrorMessage({ message = DEFAULT_ERROR_MESSAGE }: ErrorMessageProps) {
  return <Alert severity="error">{message}</Alert>
}
