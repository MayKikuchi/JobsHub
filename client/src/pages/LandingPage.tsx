import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { useNavigate } from 'react-router'

import { useLazyGetProfileQuery } from '../api/api'
import { ErrorMessage } from '../components/ErrorMessage'
import { PageContainer } from '../components/PageContainer'

export function LandingPage() {
  const navigate = useNavigate()
  // Lazy query: runs when we call `checkProfile()`, not on render.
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
    <PageContainer>
      <Stack spacing={3}>
        <Typography variant="h3" component="h1" color="primary.dark">
          JobsHub
        </Typography>
        <Stack direction="row" spacing={2}>
          {/* Material emphasis: one high-emphasis (contained) action, others medium (outlined). */}
          <Button variant="contained" onClick={handleSignIn} loading={isSigningIn}>
            Sign in
          </Button>
          <Button
            variant="outlined"
            onClick={() => navigate('/create-account')}
            disabled={isSigningIn}
          >
            Create account
          </Button>
        </Stack>
        {isError && <ErrorMessage />}
      </Stack>
    </PageContainer>
  )
}
