import Accordion from '@mui/material/Accordion'
import AccordionDetails from '@mui/material/AccordionDetails'
import AccordionSummary from '@mui/material/AccordionSummary'
import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useRef, useState } from 'react'

import {
  errorDetail,
  isNotFoundError,
  useGetResumeQuery,
  useSaveResumeMutation,
  useUploadResumeMutation,
  type MasterResume,
  type ResumeData,
} from '../api/api'
import { ErrorMessage } from '../components/ErrorMessage'
import { JsonEditor } from '../components/JsonEditor'
import { PageContainer } from '../components/PageContainer'
import { PdfPreview } from '../components/PdfPreview'

function UploadButton({ label }: { label: string }) {
  const input = useRef<HTMLInputElement>(null)
  const [upload, { isLoading, error }] = useUploadResumeMutation()

  return (
    <Stack spacing={1}>
      <Box>
        <input
          ref={input}
          type="file"
          accept=".pdf,.docx"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) upload(file)
            e.target.value = ''
          }}
        />
        <Button variant="contained" loading={isLoading} onClick={() => input.current?.click()}>
          {label}
        </Button>
      </Box>
      {isLoading && (
        <Typography variant="body2" color="text.secondary">
          Reading your resume with Claude… this can take up to a minute.
        </Typography>
      )}
      {error && <ErrorMessage message={errorDetail(error)} />}
    </Stack>
  )
}

function MasterResumeEditor({ master }: { master: MasterResume }) {
  const [data, setData] = useState<ResumeData>(master.data)
  const [context, setContext] = useState(master.additional_context)
  const [save, { isLoading, isError, isSuccess }] = useSaveResumeMutation()

  return (
    <Stack spacing={2}>
      <TextField
        label="Additional context (optional)"
        multiline
        minRows={4}
        value={context}
        onChange={(e) => setContext(e.target.value)}
        helperText="True facts not on your resume (projects, skills, achievements). Tailoring may use these; it never invents anything."
      />
      <Accordion variant="outlined" disableGutters>
        <AccordionSummary>Edit resume content (JSON)</AccordionSummary>
        <AccordionDetails>
          <JsonEditor label="Master resume" value={master.data} onValid={setData} />
        </AccordionDetails>
      </Accordion>
      <Box>
        <Button
          variant="contained"
          loading={isLoading}
          onClick={() => save({ data, additional_context: context })}
        >
          Save changes
        </Button>
      </Box>
      {isError && <ErrorMessage />}
      {isSuccess && !isLoading && <Alert severity="success">Saved.</Alert>}
    </Stack>
  )
}

export function ResumePage() {
  const { data: master, error, isLoading } = useGetResumeQuery()

  return (
    <PageContainer maxWidth="md">
      <Stack spacing={3}>
        <Box>
          <Typography variant="h4" component="h1" color="primary.dark">
            Master resume
          </Typography>
          <Typography color="text.secondary">
            Every tailored resume and cover letter is built from this. Upload your current resume
            (PDF or DOCX), check the preview, and fix anything the import got wrong.
          </Typography>
        </Box>

        {isLoading && <CircularProgress aria-label="Loading resume" />}
        {error && !isNotFoundError(error) && <ErrorMessage />}

        {isNotFoundError(error) && <UploadButton label="Upload resume" />}

        {master && (
          <>
            <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
              <UploadButton label="Replace with new upload" />
              <Typography variant="body2" color="text.secondary">
                From {master.source_filename || 'manual edits'}
              </Typography>
            </Stack>
            {/* key = remount editor when the server copy changes (e.g. after a new upload) */}
            <MasterResumeEditor key={master.updated_at} master={master} />
            <PdfPreview
              src={`/api/resume/preview.pdf?v=${encodeURIComponent(master.updated_at)}`}
              title="Master resume preview"
            />
          </>
        )}
      </Stack>
    </PageContainer>
  )
}
