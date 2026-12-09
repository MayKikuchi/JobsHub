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
import FormControlLabel from '@mui/material/FormControlLabel'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useRef, useState } from 'react'

import {
  errorDetail,
  useConvertResumeMutation,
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

// Pick a file, then choose how to store it: read by Claude (editable) or kept as-is.
function UploadButton() {
  const input = useRef<HTMLInputElement>(null)
  const [upload, { isLoading, error }] = useUploadResumeMutation()
  const [file, setFile] = useState<File | null>(null)
  const [name, setName] = useState('')
  const [mode, setMode] = useState<'parse' | 'as-is'>('parse')
  const [reading, setReading] = useState(false) // which message to show while uploading

  async function submit() {
    if (!file) return
    const parse = mode === 'parse'
    setReading(parse)
    setFile(null)
    try {
      await upload({ file, name: name.trim() || undefined, parse }).unwrap()
    } catch {
      // Shown below via `error`.
    }
  }

  return (
    <Box>
      <input
        ref={input}
        type="file"
        accept=".pdf,.docx"
        hidden
        onChange={(e) => {
          const picked = e.target.files?.[0]
          if (picked) {
            setFile(picked)
            setName(picked.name.replace(/\.[^.]+$/, ''))
          }
          e.target.value = ''
        }}
      />
      <Button variant="outlined" loading={isLoading} onClick={() => input.current?.click()}>
        Upload resume
      </Button>
      {isLoading && reading && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Reading your resume with Claude… this can take up to a minute.
        </Typography>
      )}
      {error && <ErrorMessage message={errorDetail(error)} />}

      <Dialog open={file !== null} onClose={() => setFile(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Upload {file?.name}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField
              label="Resume name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              helperText="Only you see this."
            />
            <RadioGroup value={mode} onChange={(e) => setMode(e.target.value as 'parse' | 'as-is')}>
              <FormControlLabel
                value="parse"
                control={<Radio />}
                label={
                  <Box sx={{ py: 1 }}>
                    <Typography>Read it with Claude (recommended)</Typography>
                    <Typography variant="body2" color="text.secondary">
                      Converts it to the ATS-friendly template so you can edit and preview it here.
                      Takes up to a minute.
                    </Typography>
                  </Box>
                }
              />
              <FormControlLabel
                value="as-is"
                control={<Radio />}
                label={
                  <Box sx={{ py: 1 }}>
                    <Typography>Keep my file as-is</Typography>
                    <Typography variant="body2" color="text.secondary">
                      Stores your file exactly as it is; nothing is sent to Claude now. When you
                      generate documents for a job, Claude reads its text then. You can convert it
                      later to make it editable.
                    </Typography>
                  </Box>
                }
              />
            </RadioGroup>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setFile(null)}>Cancel</Button>
          <Button variant="contained" onClick={submit}>
            Upload
          </Button>
        </DialogActions>
      </Dialog>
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
  const [convert, convertState] = useConvertResumeMutation()
  // As-is Word files have no PDF to preview; as-is PDFs preview as the original file.
  const canPreview = resume.parsed || resume.original_media_type === 'application/pdf'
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
          {!resume.parsed && <Chip label="Original file" variant="outlined" size="small" />}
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
        {canPreview && <Button onClick={() => setMode('preview')}>Preview</Button>}
        {resume.parsed ? (
          <Button onClick={() => setMode('edit')}>Edit</Button>
        ) : (
          <Button loading={convertState.isLoading} onClick={() => convert(resume.id)}>
            Convert with Claude
          </Button>
        )}
        {resume.original_media_type && (
          <Button href={`/api/resumes/${resume.id}/original?download=true`}>
            Download original
          </Button>
        )}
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
      {convertState.isLoading && (
        <Typography variant="body2" color="text.secondary" sx={{ px: 2, pb: 1 }}>
          Reading your resume with Claude… this can take up to a minute.
        </Typography>
      )}
      {convertState.error && <ErrorMessage message={errorDetail(convertState.error)} />}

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
