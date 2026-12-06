import { useNavigate } from 'react-router'

import { useLazyGetProfileQuery } from '../api/api'
import { Button } from '../components/Button'
import { ErrorMessage } from '../components/ErrorMessage'

export function LandingPage() {
  const navigate = useNavigate()
  // Lazy query: runs when we call `checkProfile()`, not on render. RTK Query tracks
  // loading/error state for us, replacing the old useState flags.
  const [checkProfile, { isFetching: isSigningIn, isError }] = useLazyGetProfileQuery()

  async function handleSignIn() {
    try {
      // unwrap() returns the data, or throws if the request failed.
      await checkProfile().unwrap()
      navigate('/home')
    } catch {
      // Error is shown via `isError` below.
      // KNOWN GAP (SPEC.md): should eventually say "No profile found. Create an account."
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
      {isError && <ErrorMessage />}
    </main>
  )
}
