import Button from '@mui/material/Button'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { Navigate, Link as RouterLink } from 'react-router'

import { useGetMeQuery } from '../api/api'
import { PageContainer } from '../components/PageContainer'

export function LandingPage() {
  // Already signed in (valid session cookie) → straight to the app.
  const { data: me } = useGetMeQuery()
  if (me) return <Navigate to="/home" replace />

  return (
    <PageContainer>
      <Stack spacing={3}>
        <Typography variant="h3" component="h1" color="primary.dark">
          JobsHub
        </Typography>
        <Typography color="text.secondary">
          Save job postings, track applications, and tailor your resume and cover letter for each
          one.
        </Typography>
        <Stack direction="row" spacing={2}>
          {/* Material emphasis: one high-emphasis (contained) action, others medium (outlined). */}
          <Button variant="contained" component={RouterLink} to="/sign-in">
            Sign in
          </Button>
          <Button variant="outlined" component={RouterLink} to="/create-account">
            Create account
          </Button>
        </Stack>
      </Stack>
    </PageContainer>
  )
}
