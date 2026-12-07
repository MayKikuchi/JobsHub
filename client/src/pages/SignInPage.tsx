import Button from '@mui/material/Button'
import Link from '@mui/material/Link'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useState, type FormEvent } from 'react'
import { Link as RouterLink, useNavigate } from 'react-router'

import { isUnauthorizedError, useLoginMutation } from '../api/api'
import { ErrorMessage } from '../components/ErrorMessage'
import { PageContainer } from '../components/PageContainer'

export function SignInPage() {
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [login, { isLoading, error }] = useLoginMutation()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      await login({ username: username.trim(), password }).unwrap()
      navigate('/home')
    } catch {
      // Shown via `error`.
    }
  }

  return (
    <PageContainer>
      <Stack spacing={3}>
        <Typography variant="h4" component="h1" color="primary.dark">
          Sign in
        </Typography>
        <Stack component="form" spacing={2} onSubmit={handleSubmit}>
          <TextField
            label="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoFocus
            required
          />
          <TextField
            label="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
          <Button type="submit" variant="contained" loading={isLoading}>
            Sign in
          </Button>
          {error && (
            <ErrorMessage
              message={isUnauthorizedError(error) ? 'Wrong username or password.' : undefined}
            />
          )}
        </Stack>
        <Typography>
          New here?{' '}
          <Link component={RouterLink} to="/create-account">
            Create an account
          </Link>
        </Typography>
      </Stack>
    </PageContainer>
  )
}
