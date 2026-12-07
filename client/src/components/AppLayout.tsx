import AppBar from '@mui/material/AppBar'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Toolbar from '@mui/material/Toolbar'
import Typography from '@mui/material/Typography'
import { Navigate, Outlet, Link as RouterLink } from 'react-router'

import { isNotFoundError, useGetProfileQuery } from '../api/api'
import { ErrorMessage } from './ErrorMessage'
import { PageContainer } from './PageContainer'

// Layout for signed-in pages: app bar + page content. Redirects to / if no profile exists.
export function AppLayout() {
  const { error, isLoading } = useGetProfileQuery()

  if (isLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 10 }}>
        <CircularProgress aria-label="Loading" />
      </Box>
    )
  }
  if (isNotFoundError(error)) return <Navigate to="/" replace />
  if (error) {
    return (
      <PageContainer>
        <ErrorMessage />
      </PageContainer>
    )
  }

  return (
    <>
      <AppBar position="static" elevation={0}>
        <Toolbar sx={{ gap: 1 }}>
          <Typography
            variant="h6"
            component={RouterLink}
            to="/home"
            sx={{ color: 'inherit', textDecoration: 'none', flexGrow: 1 }}
          >
            JobsHub
          </Typography>
          <Button color="inherit" component={RouterLink} to="/home">
            Jobs
          </Button>
          <Button color="inherit" component={RouterLink} to="/resume">
            Resume
          </Button>
        </Toolbar>
      </AppBar>
      <Outlet />
    </>
  )
}
