import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Stack from '@mui/material/Stack'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { useSearchParams } from 'react-router'

import { useGetProfileQuery } from '../api/api'
import { PageContainer } from '../components/PageContainer'
import { ProfileForm } from '../components/ProfileForm'
import { ResumeSection } from '../components/ResumeSection'

type SettingsTab = 'profile' | 'resume'

export function SettingsPage() {
  const [params, setParams] = useSearchParams()
  const tab: SettingsTab = params.get('tab') === 'resume' ? 'resume' : 'profile'
  const { data: profile } = useGetProfileQuery()
  const [saved, setSaved] = useState(false)

  return (
    <PageContainer maxWidth="md">
      <Stack spacing={3}>
        <Typography variant="h4" component="h1" color="primary.dark">
          Profile & settings
        </Typography>
        <Tabs value={tab} onChange={(_e, value: SettingsTab) => setParams({ tab: value })}>
          <Tab value="profile" label="Profile" />
          <Tab value="resume" label="Resume" />
        </Tabs>

        {tab === 'profile' && profile && (
          <Box sx={{ maxWidth: 480 }}>
            <Stack spacing={2}>
              <Typography color="text.secondary">
                What you're looking for. Used to describe your search across the app.
              </Typography>
              <ProfileForm
                // Remount with fresh values after a save.
                key={profile.updated_at}
                initial={profile}
                submitLabel="Save changes"
                onSaved={() => setSaved(true)}
              />
              {saved && <Alert severity="success">Profile saved.</Alert>}
            </Stack>
          </Box>
        )}

        {tab === 'resume' && <ResumeSection />}
      </Stack>
    </PageContainer>
  )
}
