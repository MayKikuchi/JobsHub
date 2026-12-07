import AppBar from '@mui/material/AppBar'
import Avatar from '@mui/material/Avatar'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Divider from '@mui/material/Divider'
import IconButton from '@mui/material/IconButton'
import ListItemText from '@mui/material/ListItemText'
import Menu from '@mui/material/Menu'
import MenuItem from '@mui/material/MenuItem'
import Toolbar from '@mui/material/Toolbar'
import Tooltip from '@mui/material/Tooltip'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useDispatch } from 'react-redux'
import { Navigate, Outlet, Link as RouterLink, useNavigate } from 'react-router'

import { api, isNotFoundError, useGetProfileQuery, useGetResumeQuery } from '../api/api'
import { ErrorMessage } from './ErrorMessage'
import { PageContainer } from './PageContainer'

function initials(name: string | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return ''
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

function ProfileMenu({ jobTitle }: { jobTitle: string }) {
  const navigate = useNavigate()
  const dispatch = useDispatch()
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const { data: resume } = useGetResumeQuery()
  const name = resume?.data.name
  const go = (to: string) => {
    setAnchor(null)
    navigate(to)
  }

  return (
    <>
      <Tooltip title="Profile & settings">
        <IconButton onClick={(e) => setAnchor(e.currentTarget)} aria-label="Open profile menu">
          <Avatar
            sx={{
              bgcolor: 'secondary.main',
              color: 'secondary.contrastText',
              width: 34,
              height: 34,
            }}
          >
            {initials(name)}
          </Avatar>
        </IconButton>
      </Tooltip>
      <Menu
        anchorEl={anchor}
        open={anchor !== null}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <Box sx={{ px: 2, py: 1 }}>
          <Typography sx={{ fontWeight: 600 }}>{name || 'Your profile'}</Typography>
          <Typography variant="body2" color="text.secondary">
            {jobTitle}
          </Typography>
        </Box>
        <Divider />
        <MenuItem onClick={() => go('/settings?tab=profile')}>
          <ListItemText>Profile & settings</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => go('/settings?tab=resume')}>
          <ListItemText>Resume</ListItemText>
        </MenuItem>
        <Divider />
        <MenuItem
          onClick={() => {
            setAnchor(null)
            dispatch(api.util.resetApiState()) // clear cached data on sign-out
            navigate('/')
          }}
        >
          <ListItemText>Sign out</ListItemText>
        </MenuItem>
      </Menu>
    </>
  )
}

// Layout for signed-in pages: app bar + page content. Redirects to / if no profile exists.
export function AppLayout() {
  const { data: profile, error, isLoading } = useGetProfileQuery()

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
          <ProfileMenu jobTitle={profile?.job_title ?? ''} />
        </Toolbar>
      </AppBar>
      <Outlet />
    </>
  )
}
