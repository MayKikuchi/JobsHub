import Link from '@mui/material/Link'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { Link as RouterLink, useNavigate } from 'react-router'

import { PageContainer } from '../components/PageContainer'
import { ProfileForm } from '../components/ProfileForm'

export function CreateAccountPage() {
  const navigate = useNavigate()
  return (
    <PageContainer>
      <Stack spacing={3}>
        <Typography variant="h4" component="h1" color="primary.dark">
          Create account
        </Typography>
        <ProfileForm mode="signup" submitLabel="Create account" onSaved={() => navigate('/home')} />
        <Typography>
          Already have an account?{' '}
          <Link component={RouterLink} to="/sign-in">
            Sign in
          </Link>
        </Typography>
      </Stack>
    </PageContainer>
  )
}
