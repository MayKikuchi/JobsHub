import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'

import { useSaveJobMutation } from '../api/api'
import { DEFAULT_ERROR_MESSAGE } from '../messages'
import { ErrorMessage } from './ErrorMessage'

const EMPTY = { url: '', title: '', company: '', location: '', description: '' }

// Manual "Add job" form, for postings the Chrome extension can't capture.
export function AddJobDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const [form, setForm] = useState(EMPTY)
  const [showErrors, setShowErrors] = useState(false)
  const [saveJob, { isLoading, isError }] = useSaveJobMutation()

  const missing = {
    url: form.url.trim() === '',
    title: form.title.trim() === '',
    company: form.company.trim() === '',
  }

  const field = (name: keyof typeof EMPTY) => ({
    value: form[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [name]: e.target.value })),
  })

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (Object.values(missing).some(Boolean)) {
      setShowErrors(true)
      return
    }
    try {
      const result = await saveJob({
        source: 'manual',
        url: form.url.trim(),
        title: form.title.trim(),
        company: form.company.trim(),
        location: form.location.trim() || null,
        description: form.description,
      }).unwrap()
      setForm(EMPTY)
      setShowErrors(false)
      onClose()
      navigate(`/jobs/${result.job.id}`)
    } catch {
      // Shown via isError.
    }
  }

  const errorProps = (key: keyof typeof missing) => ({
    error: showErrors && missing[key],
    helperText: showErrors && missing[key] ? DEFAULT_ERROR_MESSAGE : undefined,
  })

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <form onSubmit={handleSubmit} noValidate>
        <DialogTitle>Add job</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField label="Job posting URL" required {...field('url')} {...errorProps('url')} />
            <TextField label="Title" required {...field('title')} {...errorProps('title')} />
            <TextField label="Company" required {...field('company')} {...errorProps('company')} />
            <TextField label="Location" {...field('location')} />
            <TextField label="Description" multiline minRows={6} {...field('description')} />
            {isError && <ErrorMessage />}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" loading={isLoading}>
            Save job
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
