import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardActionArea from '@mui/material/CardActionArea'
import CardContent from '@mui/material/CardContent'
import Chip from '@mui/material/Chip'
import CircularProgress from '@mui/material/CircularProgress'
import Stack from '@mui/material/Stack'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { Link as RouterLink } from 'react-router'

import { useGetProfileQuery, useListJobsQuery, type Job, type JobStatus } from '../api/api'
import { AddJobDialog } from '../components/AddJobDialog'
import { ErrorMessage } from '../components/ErrorMessage'
import { PageContainer } from '../components/PageContainer'
import { formatDate, JOB_STATUSES, statusInfo } from '../jobStatus'

type Filter = 'active' | JobStatus

const SOURCE_LABELS: Record<string, string> = {
  google_jobs: 'Google Jobs',
  linkedin: 'LinkedIn',
  indeed: 'Indeed',
  manual: 'Manual',
}

function JobCard({ job }: { job: Job }) {
  const status = statusInfo(job.status)
  return (
    <Card>
      <CardActionArea component={RouterLink} to={`/jobs/${job.id}`}>
        <CardContent>
          <Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between' }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="h6" component="h2" color="primary.dark" noWrap>
                {job.title}
              </Typography>
              <Typography color="text.secondary" noWrap>
                {[job.company, job.location].filter(Boolean).join(' · ')}
              </Typography>
            </Box>
            <Chip label={status.label} color={status.color} size="small" />
          </Stack>
          <Stack direction="row" spacing={1} sx={{ mt: 1.5, alignItems: 'center' }}>
            <Chip
              label={SOURCE_LABELS[job.source] ?? job.source}
              size="small"
              variant="outlined"
            />
            <Typography variant="body2" color="text.secondary">
              Saved {formatDate(job.created_at)}
              {job.applied_at && ` · Applied ${formatDate(job.applied_at)}`}
            </Typography>
          </Stack>
        </CardContent>
      </CardActionArea>
    </Card>
  )
}

export function HomePage() {
  const [filter, setFilter] = useState<Filter>('active')
  const [addOpen, setAddOpen] = useState(false)
  const { data: profile } = useGetProfileQuery()
  const { data: jobs, isLoading, isError } = useListJobsQuery(
    filter === 'active' ? undefined : filter,
  )

  return (
    <PageContainer maxWidth="md">
      <Stack spacing={3}>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <Box>
            <Typography variant="h4" component="h1" color="primary.dark">
              Jobs
            </Typography>
            {profile && (
              <Typography color="text.secondary">
                Looking for {profile.job_title} · {profile.city} · {profile.years_experience} yrs
                experience
              </Typography>
            )}
          </Box>
          <Button variant="contained" onClick={() => setAddOpen(true)}>
            Add job
          </Button>
        </Stack>

        <Tabs
          value={filter}
          onChange={(_e, value: Filter) => setFilter(value)}
          variant="scrollable"
          allowScrollButtonsMobile
        >
          <Tab value="active" label="Active" />
          {JOB_STATUSES.map((s) => (
            <Tab key={s.value} value={s.value} label={s.label} />
          ))}
        </Tabs>

        {isLoading && (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress aria-label="Loading jobs" />
          </Box>
        )}
        {isError && <ErrorMessage />}
        {jobs && jobs.length === 0 && (
          <Typography color="text.secondary">
            No jobs here yet. Save postings from Google Jobs with the JobsHub Chrome extension, or
            click Add job.
          </Typography>
        )}
        {jobs?.map((job) => <JobCard key={job.id} job={job} />)}
      </Stack>
      <AddJobDialog open={addOpen} onClose={() => setAddOpen(false)} />
    </PageContainer>
  )
}
