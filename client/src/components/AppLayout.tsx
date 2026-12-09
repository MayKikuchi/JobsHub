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

import {
  api,
  isUnauthorizedError,
  useGetMeQuery,
  useGetProfileQuery,
  useGetResumeQuery,
  useListResumesQuery,
  useLogoutMutation,
} from '../api/api'
import { ErrorMessage } from './ErrorMessage'
import { PageContainer } from './PageContainer'

function initials(name: string | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return ''
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

function ProfileMenu({ username, jobTitle }: { username: string; jobTitle: string }) {
  const navigate = useNavigate()
  const dispatch = useDispatch()
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const { data: resumes } = useListResumesQuery()
  const defaultId = resumes?.find((r) => r.is_default)?.id
  const { data: resume } = useGetResumeQuery(defaultId ?? 0, { skip: defaultId === undefined })
  const [logout] = useLogoutMutation()
  const name = resume?.data?.name || username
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
            @{username} · {jobTitle}
          </Typography>
        </Box>
        <Divider />
        <MenuItem onClick={() => go('/settings?tab=profile')}>
          <ListItemText>Profile & settings</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => go('/settings?tab=resume')}>
          <ListItemText>Resumes</ListItemText>
        </MenuItem>
        <MenuItem onClick={() => go('/settings?tab=resume&make=1')}>
          <ListItemText>Make Resume</ListItemText>
        </MenuItem>
        <Divider />
        <MenuItem
          onClick={async () => {
            setAnchor(null)
            try {
              await logout().unwrap()
            } finally {
              dispatch(api.util.resetApiState()) // never show this user's cached data to the next
              navigate('/')
            }
          }}
        >
          <ListItemText>Sign out</ListItemText>
        </MenuItem>
      </Menu>
    </>
  )
}

// Layout for signed-in pages: app bar + page content. Redirects to /sign-in if not signed in.
export function AppLayout() {
  const { data: me, error: meError, isLoading: meLoading } = useGetMeQuery()
  const { data: profile, error, isLoading } = useGetProfileQuery(undefined, { skip: !me })

  if (meLoading || isLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 10 }}>
        <CircularProgress aria-label="Loading" />
      </Box>
    )
  }
  // Not signed in (no or expired session) → sign-in page.
  if (isUnauthorizedError(meError) || isUnauthorizedError(error)) {
    return <Navigate to="/sign-in" replace />
  }
  if (meError || error || !me) {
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
          <ProfileMenu username={me.username} jobTitle={profile?.job_title ?? ''} />
        </Toolbar>
      </AppBar>
      <Outlet />
    </>
  )
}
