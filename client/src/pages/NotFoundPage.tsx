import Link from '@mui/material/Link'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { Link as RouterLink } from 'react-router'

import { PageContainer } from '../components/PageContainer'

export function NotFoundPage() {
  return (
    <PageContainer>
      <Stack spacing={2}>
        <Typography variant="h4" component="h1" color="primary.dark">
          Page not found
        </Typography>
        {/* MUI styling + React Router navigation (no full page reload). */}
        <Link component={RouterLink} to="/">
          Back to start
        </Link>
      </Stack>
    </PageContainer>
  )
}
