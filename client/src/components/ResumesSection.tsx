import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Card from '@mui/material/Card'
import CardActions from '@mui/material/CardActions'
import CardContent from '@mui/material/CardContent'
import Chip from '@mui/material/Chip'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Stack from '@mui/material/Stack'
import Typography from '@mui/material/Typography'
import { useRef, useState } from 'react'

import {
  errorDetail,
  useDeleteResumeMutation,
  useGetResumeQuery,
  useListResumesQuery,
  useSetDefaultResumeMutation,
  useUploadResumeMutation,
  type ResumeSummary,
} from '../api/api'
import { ErrorMessage } from './ErrorMessage'
import { PdfPreview } from './PdfPreview'
import { ResumeBuilderDialog } from './ResumeBuilderDialog'

function UploadButton() {
  const input = useRef<HTMLInputElement>(null)
  const [upload, { isLoading, error }] = useUploadResumeMutation()

  return (
    <Box>
      <input
        ref={input}
        type="file"
        accept=".pdf,.docx"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) upload({ file })
          e.target.value = ''
        }}
      />
      <Button variant="outlined" loading={isLoading} onClick={() => input.current?.click()}>
        Upload resume
      </Button>
      {isLoading && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Reading your resume with Claude… this can take up to a minute.
        </Typography>
      )}
      {error && <ErrorMessage message={errorDetail(error)} />}
    </Box>
  )
}

// Loads the full resume, then opens the wizard on it.
function EditResumeDialog({ id, onClose }: { id: number; onClose: () => void }) {
  const { data: resume, error } = useGetResumeQuery(id)
  if (error) return <ErrorMessage />
  if (!resume) return null
  return <ResumeBuilderDialog open resume={resume} onClose={onClose} />
}

function ResumeCard({ resume }: { resume: ResumeSummary }) {
  const [setDefault, defaultState] = useSetDefaultResumeMutation()
  const [remove, removeState] = useDeleteResumeMutation()
  const [mode, setMode] = useState<'idle' | 'preview' | 'edit' | 'delete'>('idle')
  const close = () => setMode('idle')

  return (
    <Card variant="outlined">
      <CardContent>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Typography variant="h6" component="h3">
            {resume.name}
          </Typography>
          {resume.is_default && <Chip label="Default" color="primary" size="small" />}
        </Stack>
        <Typography variant="body2" color="text.secondary">
          {resume.source_filename ? `Uploaded from ${resume.source_filename}` : 'Made in JobsHub'} ·
          updated{' '}
          {new Date(resume.updated_at).toLocaleString(undefined, {
            dateStyle: 'short',
            timeStyle: 'short',
          })}
        </Typography>
      </CardContent>
      <CardActions sx={{ flexWrap: 'wrap' }}>
        <Button onClick={() => setMode('preview')}>Preview</Button>
        <Button onClick={() => setMode('edit')}>Edit</Button>
        {!resume.is_default && (
          <Button loading={defaultState.isLoading} onClick={() => setDefault(resume.id)}>
            Make default
          </Button>
        )}
        <Button color="error" onClick={() => setMode('delete')}>
          Delete
        </Button>
      </CardActions>
      {(defaultState.isError || removeState.isError) && <ErrorMessage />}

      <Dialog open={mode === 'preview'} onClose={close} maxWidth="md" fullWidth>
        <DialogTitle>{resume.name}</DialogTitle>
        <DialogContent>
          <PdfPreview
            src={`/api/resumes/${resume.id}/preview.pdf?v=${encodeURIComponent(resume.updated_at)}`}
            title={`${resume.name} preview`}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={close}>Close</Button>
        </DialogActions>
      </Dialog>

      {mode === 'edit' && <EditResumeDialog id={resume.id} onClose={close} />}

      <Dialog open={mode === 'delete'} onClose={close}>
        <DialogTitle>Delete “{resume.name}”?</DialogTitle>
        <DialogContent>
          Documents already generated for jobs are kept.
          {resume.is_default && ' Your most recently updated other resume becomes the default.'}
        </DialogContent>
        <DialogActions>
          <Button onClick={close}>Cancel</Button>
          <Button
            color="error"
            variant="contained"
            onClick={() => {
              close()
              remove(resume.id)
            }}
          >
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </Card>
  )
}

export function ResumesSection({
  makeOpen,
  onMakeOpenChange,
}: {
  makeOpen: boolean
  onMakeOpenChange: (open: boolean) => void
}) {
  const { data: resumes, error, isLoading } = useListResumesQuery()

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h5" component="h2" color="primary.dark">
          Resumes
        </Typography>
        <Typography color="text.secondary">
          Tailored resumes and cover letters are built from your default resume, or another one you
          pick on the job page. Make one here with the ATS-friendly template, or upload your current
          resume (PDF or DOCX).
        </Typography>
      </Box>

      <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-start' }}>
        <Button variant="contained" onClick={() => onMakeOpenChange(true)}>
          Make Resume
        </Button>
        <UploadButton />
      </Stack>

      {isLoading && <CircularProgress aria-label="Loading resumes" />}
      {error && <ErrorMessage />}
      {resumes?.length === 0 && <Typography>No resumes yet.</Typography>}
      {resumes?.map((r) => (
        <ResumeCard key={r.id} resume={r} />
      ))}

      {/* Mounted only while open, so each Make Resume starts fresh. */}
      {makeOpen && <ResumeBuilderDialog open onClose={() => onMakeOpenChange(false)} />}
    </Stack>
  )
}
