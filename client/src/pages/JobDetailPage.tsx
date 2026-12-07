import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogTitle from '@mui/material/DialogTitle'
import Link from '@mui/material/Link'
import MenuItem from '@mui/material/MenuItem'
import Paper from '@mui/material/Paper'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { Link as RouterLink, useNavigate, useParams } from 'react-router'

import {
  isNotFoundError,
  useDeleteJobMutation,
  useGetJobQuery,
  useUpdateJobMutation,
  type Job,
  type JobStatus,
} from '../api/api'
import { ErrorMessage } from '../components/ErrorMessage'
import { JobDocumentsSection } from '../components/JobDocumentsSection'
import { PageContainer } from '../components/PageContainer'
import { formatDate, JOB_STATUSES } from '../jobStatus'

function NotesEditor({ job }: { job: Job }) {
  const [notes, setNotes] = useState(job.notes)
  const [updateJob, { isLoading, isError }] = useUpdateJobMutation()
  const dirty = notes !== job.notes

  return (
    <Stack spacing={1}>
      <TextField
        label="Notes"
        multiline
        minRows={3}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Referral, recruiter name, interview dates…"
      />
      <Box>
        <Button
          variant="outlined"
          disabled={!dirty}
          loading={isLoading}
          onClick={() => updateJob({ id: job.id, changes: { notes } })}
        >
          Save notes
        </Button>
      </Box>
      {isError && <ErrorMessage />}
    </Stack>
  )
}

export function JobDetailPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const { data: job, error, isLoading } = useGetJobQuery(id, { skip: !Number.isInteger(id) })
  const [updateJob, { isError: statusError }] = useUpdateJobMutation()
  const [deleteJob, { isLoading: deleting }] = useDeleteJobMutation()
  const [confirmDelete, setConfirmDelete] = useState(false)

  if (isLoading) {
    return (
      <PageContainer maxWidth="md">
        <Box sx={{ display: 'flex', justifyContent: 'center' }}>
          <CircularProgress aria-label="Loading job" />
        </Box>
      </PageContainer>
    )
  }
  if (!Number.isInteger(id) || isNotFoundError(error)) {
    return (
      <PageContainer maxWidth="md">
        <Typography variant="h5" component="h1">
          Job not found
        </Typography>
        <Link component={RouterLink} to="/home">
          Back to jobs
        </Link>
      </PageContainer>
    )
  }
  if (error || !job) {
    return (
      <PageContainer maxWidth="md">
        <ErrorMessage />
      </PageContainer>
    )
  }

  const details = [job.salary, job.employment_type, job.posted_label].filter(Boolean)

  return (
    <PageContainer maxWidth="md">
      <Stack spacing={3}>
        <Link component={RouterLink} to="/home">
          ← Back to jobs
        </Link>

        <Box>
          <Typography variant="h4" component="h1" color="primary.dark">
            {job.title}
          </Typography>
          <Typography variant="h6" color="text.secondary">
            {[job.company, job.location].filter(Boolean).join(' · ')}
          </Typography>
          {details.length > 0 && (
            <Stack direction="row" spacing={1} sx={{ mt: 1, flexWrap: 'wrap' }}>
              {details.map((d) => (
                <Chip key={d} label={d} size="small" variant="outlined" />
              ))}
            </Stack>
          )}
        </Box>

        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: 'center' }}>
          <TextField
            select
            label="Status"
            value={job.status}
            onChange={(e) =>
              updateJob({ id: job.id, changes: { status: e.target.value as JobStatus } })
            }
            sx={{ minWidth: 200 }}
          >
            {JOB_STATUSES.map((s) => (
              <MenuItem key={s.value} value={s.value}>
                {s.label}
              </MenuItem>
            ))}
          </TextField>
          <Typography color="text.secondary">
            Saved {formatDate(job.created_at)}
            {job.applied_at && ` · Applied ${formatDate(job.applied_at)}`}
          </Typography>
        </Stack>
        {statusError && <ErrorMessage />}

        <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', gap: 1 }}>
          {job.apply_links.map((link) => (
            <Button
              key={link.url}
              variant="contained"
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {link.label || 'Apply'}
            </Button>
          ))}
          <Button variant="outlined" href={job.url} target="_blank" rel="noopener noreferrer">
            View original posting
          </Button>
        </Stack>

        <NotesEditor key={job.id} job={job} />

        <JobDocumentsSection jobId={job.id} />

        <Box>
          <Typography variant="h5" component="h2" color="primary.dark" gutterBottom>
            Job description
          </Typography>
          <Paper variant="outlined" sx={{ p: 2, whiteSpace: 'pre-wrap' }}>
            <Typography component="div">
              {job.description || 'No description saved.'}
            </Typography>
          </Paper>
        </Box>

        <Box>
          <Button color="error" onClick={() => setConfirmDelete(true)}>
            Delete job
          </Button>
        </Box>
      </Stack>

      <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)}>
        <DialogTitle>Delete this job and its notes?</DialogTitle>
        <DialogActions>
          <Button onClick={() => setConfirmDelete(false)}>Cancel</Button>
          <Button
            color="error"
            variant="contained"
            loading={deleting}
            onClick={async () => {
              try {
                await deleteJob(job.id).unwrap()
                navigate('/home')
              } catch {
                setConfirmDelete(false)
              }
            }}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </PageContainer>
  )
}
