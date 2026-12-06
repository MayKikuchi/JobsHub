type ErrorMessageProps = {
  message?: string
  id?: string
}

const DEFAULT_ERROR_MESSAGE = 'There was an error'

// Displays an error. The parent decides when to show it and (later) which message.
export function ErrorMessage({ message = DEFAULT_ERROR_MESSAGE, id }: ErrorMessageProps) {
  return (
    <p className="error-message" role="alert" id={id}>
      {message}
    </p>
  )
}
