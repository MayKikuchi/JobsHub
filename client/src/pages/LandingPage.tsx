import { useState } from 'react'
import { useNavigate } from 'react-router'

import { getProfile } from '../api/profile'
import { Button } from '../components/Button'
import { ErrorMessage } from '../components/ErrorMessage'

export function LandingPage() {
  const navigate = useNavigate()
  const [isSigningIn, setIsSigningIn] = useState(false)
  const [hasError, setHasError] = useState(false)

  async function handleSignIn() {
    setIsSigningIn(true)
    setHasError(false)
    try {
      await getProfile()
      navigate('/home')
    } catch {
      // KNOWN GAP (SPEC.md): should eventually say "No profile found. Create an account."
      setHasError(true)
      setIsSigningIn(false)
    }
  }

  return (
    <main className="page">
      <h1>JobsHub</h1>
      <div className="actions">
        <Button onClick={handleSignIn} disabled={isSigningIn}>
          {isSigningIn ? 'Signing in…' : 'Sign in'}
        </Button>
        <Button onClick={() => navigate('/create-account')} disabled={isSigningIn}>
          Create account
        </Button>
      </div>
      {hasError && <ErrorMessage />}
    </main>
  )
}
