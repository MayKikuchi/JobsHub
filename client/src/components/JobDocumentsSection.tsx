import Accordion from '@mui/material/Accordion'
import AccordionDetails from '@mui/material/AccordionDetails'
import AccordionSummary from '@mui/material/AccordionSummary'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import Chip from '@mui/material/Chip'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Link from '@mui/material/Link'
import MenuItem from '@mui/material/MenuItem'
import Stack from '@mui/material/Stack'
import Tab from '@mui/material/Tab'
import Tabs from '@mui/material/Tabs'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useState } from 'react'
import { Link as RouterLink } from 'react-router'

import {
  errorDetail,
  isNotFoundError,
  useGenerateJobDocumentsMutation,
  useGetJobDocumentsQuery,
  useListResumesQuery,
  useSaveJobDocumentsMutation,
  type JobDocuments,
  type ResumeData,
  type ResumeSummary,
} from '../api/api'
import { ErrorMessage } from './ErrorMessage'
import { JsonEditor } from './JsonEditor'
import { PdfPreview } from './PdfPreview'

const fileUrl = (jobId: number, name: string, version: string, download = false) =>
  `/api/jobs/${jobId}/documents/files/${name}?v=${encodeURIComponent(version)}${download ? '&download=true' : ''}`

function formatSize(bytes: number) {
  return bytes < 1024 ? `${bytes} B` : `${Math.round(bytes / 1024)} KB`
}

// Which resume to tailor from; starts on the default.
function ResumePicker({
  resumes,
  value,
  onChange,
}: {
  resumes: ResumeSummary[]
  value: number
  onChange: (id: number) => void
}) {
  return (
    <TextField
      select
      size="small"
      label="Tailor from"
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      sx={{ minWidth: 240 }}
    >
      {resumes.map((r) => (
        <MenuItem key={r.id} value={r.id}>
          {r.name}
          {r.is_default ? ' (default)' : ''}
        </MenuItem>
      ))}
    </TextField>
  )
}

function GenerateButton({
  jobId,
  resumeId,
  label,
  confirm,
}: {
  jobId: number
  resumeId: number
  label: string
  confirm?: boolean
}) {
  const [generate, { isLoading, error }] = useGenerateJobDocumentsMutation()
  const [confirmOpen, setConfirmOpen] = useState(false)

  return (
    <Stack spacing={1}>
      <Box>
        <Button
          variant={confirm ? 'outlined' : 'contained'}
          loading={isLoading}
          onClick={() => (confirm ? setConfirmOpen(true) : generate({ jobId, resumeId }))}
        >
          {label}
        </Button>
      </Box>
      {isLoading && (
        <Typography variant="body2" color="text.secondary">
          Tailoring with Claude and compiling PDFs… usually 30–90 seconds.
        </Typography>
      )}
      {error && <ErrorMessage message={errorDetail(error)} />}
      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)}>
        <DialogTitle>Regenerate documents?</DialogTitle>
        <DialogContent>
          This replaces the current resume and cover letter, including your edits.
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={() => {
              setConfirmOpen(false)
              generate({ jobId, resumeId })
            }}
          >
            Regenerate
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  )
}

function DocumentsEditor({ jobId, docs }: { jobId: number; docs: JobDocuments }) {
  const [resume, setResume] = useState<ResumeData>(docs.resume)
  const [greeting, setGreeting] = useState(docs.cover_letter.greeting)
  const [body, setBody] = useState(docs.cover_letter.paragraphs.join('\n\n'))
  const [closing, setClosing] = useState(docs.cover_letter.closing)
  const [save, { isLoading, error }] = useSaveJobDocumentsMutation()

  return (
    <Stack spacing={2}>
      <TextField label="Greeting" value={greeting} onChange={(e) => setGreeting(e.target.value)} />
      <TextField
        label="Cover letter body"
        multiline
        minRows={10}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        helperText="Separate paragraphs with a blank line."
      />
      <TextField label="Closing" value={closing} onChange={(e) => setClosing(e.target.value)} />
      <JsonEditor label="Tailored resume" value={docs.resume} onValid={setResume} />
      <Box>
        <Button
          variant="contained"
          loading={isLoading}
          onClick={() =>
            save({
              jobId,
              resume,
              cover_letter: {
                greeting,
                closing,
                paragraphs: body
                  .split(/\n\s*\n/)
                  .map((p) => p.trim())
                  .filter(Boolean),
              },
            })
          }
        >
          Save & re-render
        </Button>
      </Box>
      {error && <ErrorMessage message={errorDetail(error)} />}
    </Stack>
  )
}

function DocumentsView({
  jobId,
  docs,
  picker,
  resumeId,
}: {
  jobId: number
  docs: JobDocuments
  picker: React.ReactNode
  resumeId: number | undefined
}) {
  const [tab, setTab] = useState<'resume.pdf' | 'cover_letter.pdf'>('resume.pdf')

  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'flex-start' }}>
        <Button variant="contained" href={`/api/jobs/${jobId}/documents/zip`}>
          Download all (.zip)
        </Button>
        {picker}
        {resumeId !== undefined && (
          <GenerateButton jobId={jobId} resumeId={resumeId} label="Regenerate" confirm />
        )}
      </Stack>

      <Box>
        <Typography variant="subtitle2" gutterBottom>
          Keywords from the job ({docs.keyword_report.matched.length} matched,{' '}
          {docs.keyword_report.missing.length} missing)
        </Typography>
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
          {docs.keyword_report.matched.map((k) => (
            <Chip key={`m-${k}`} label={k} color="primary" size="small" />
          ))}
          {docs.keyword_report.missing.map((k) => (
            <Chip
              key={`x-${k}`}
              label={k}
              variant="outlined"
              size="small"
              title="Not in your material, so not added"
            />
          ))}
        </Stack>
        {docs.notes && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            {docs.notes}
          </Typography>
        )}
      </Box>

      <Tabs value={tab} onChange={(_e, v) => setTab(v)}>
        <Tab value="resume.pdf" label="Resume" />
        <Tab value="cover_letter.pdf" label="Cover letter" />
      </Tabs>
      <PdfPreview src={fileUrl(jobId, tab, docs.updated_at)} title={tab} />

      <Box>
        <Typography variant="subtitle2" gutterBottom>
          Files
        </Typography>
        <Stack spacing={0.5}>
          {docs.files.map((f) => (
            <Typography key={f.name} variant="body2">
              <Link href={fileUrl(jobId, f.name, f.updated_at, true)}>{f.download_name}</Link>{' '}
              <Box component="span" sx={{ color: 'text.secondary' }}>
                · {formatSize(f.size)}
              </Box>
            </Typography>
          ))}
        </Stack>
      </Box>

      <Accordion variant="outlined" disableGutters>
        <AccordionSummary>Edit resume & cover letter</AccordionSummary>
        <AccordionDetails>
          <DocumentsEditor key={docs.updated_at} jobId={jobId} docs={docs} />
        </AccordionDetails>
      </Accordion>
    </Stack>
  )
}

export function JobDocumentsSection({ jobId }: { jobId: number }) {
  const { data: docs, error, isLoading } = useGetJobDocumentsQuery(jobId)
  const { data: resumes } = useListResumesQuery()
  const [picked, setPicked] = useState<number>()
  const resumeId = picked ?? resumes?.find((r) => r.is_default)?.id
  const picker =
    resumes && resumes.length > 1 && resumeId !== undefined ? (
      <ResumePicker resumes={resumes} value={resumeId} onChange={setPicked} />
    ) : null

  return (
    <Box component="section" aria-label="Application documents">
      <Typography variant="h5" component="h2" color="primary.dark" gutterBottom>
        Resume & cover letter
      </Typography>
      {isLoading && <CircularProgress aria-label="Loading documents" />}
      {error && !isNotFoundError(error) && <ErrorMessage />}
      {docs && <DocumentsView jobId={jobId} docs={docs} picker={picker} resumeId={resumeId} />}
      {isNotFoundError(error) &&
        resumes &&
        (resumeId === undefined ? (
          <Typography>
            <Link component={RouterLink} to="/settings?tab=resume">
              Make or upload a resume
            </Link>{' '}
            first, then come back to generate a tailored resume and cover letter.
          </Typography>
        ) : (
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1, alignItems: 'flex-start' }}>
            {picker}
            <GenerateButton
              jobId={jobId}
              resumeId={resumeId}
              label="Generate tailored resume & cover letter"
            />
          </Stack>
        ))}
    </Box>
  )
}
