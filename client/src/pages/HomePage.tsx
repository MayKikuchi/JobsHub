import Box from '@mui/material/Box'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import CircularProgress from '@mui/material/CircularProgress'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { Navigate } from 'react-router'

import { isNotFoundError, useGetProfileQuery } from '../api/api'
import { ErrorMessage } from '../components/ErrorMessage'
import { PageContainer } from '../components/PageContainer'

export function HomePage() {
  // RTK Query fetches on mount, caches the result, and tracks loading/error state.
  const { data: profile, error, isLoading } = useGetProfileQuery()

  if (isLoading) {
    return (
      <PageContainer>
        <Box sx={{ display: 'flex', justifyContent: 'center' }}>
          <CircularProgress aria-label="Loading profile" />
        </Box>
      </PageContainer>
    )
  }

  if (isNotFoundError(error)) {
    return <Navigate to="/" replace /> // SPEC: no profile → back to landing
  }

  if (error || !profile) {
    return (
      <PageContainer>
        <ErrorMessage />
      </PageContainer>
    )
  }

  const rows = [
    { label: 'City', value: profile.city },
    { label: 'Target job title', value: profile.job_title },
    { label: 'Years of experience', value: profile.years_experience },
  ]

  return (
    <PageContainer>
      <Stack spacing={4}>
        <Typography variant="h4" component="h1" color="primary.dark">
          Welcome back
        </Typography>

        {/* Earth-yellow accent bar from the secondary palette color. */}
        <Card
          component="section"
          aria-label="Your profile"
          sx={{ borderTop: 4, borderColor: 'secondary.main' }}
        >
          <CardContent>
            <Typography variant="h6" component="h2" gutterBottom>
              Your profile
            </Typography>
            <Stack component="dl" spacing={1} sx={{ m: 0 }}>
              {rows.map(({ label, value }) => (
                <Box key={label} sx={{ display: 'flex', gap: 2 }}>
                  <Typography component="dt" color="text.secondary" sx={{ minWidth: 180 }}>
                    {label}
                  </Typography>
                  <Typography component="dd" sx={{ m: 0 }}>
                    {value}
                  </Typography>
                </Box>
              ))}
            </Stack>
          </CardContent>
        </Card>

        <Box component="section" aria-label="Job listings">
          <Typography variant="h5" component="h2" color="primary.dark" gutterBottom>
            Job listings
          </Typography>
          <Typography color="text.secondary">Job listings coming soon.</Typography>
        </Box>
      </Stack>
    </PageContainer>
  )
}
