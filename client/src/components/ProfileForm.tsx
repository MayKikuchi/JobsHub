import Button from '@mui/material/Button'
import MenuItem from '@mui/material/MenuItem'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import { useState, type FormEvent } from 'react'

import { useSaveProfileMutation, type ProfileInput } from '../api/api'
import { CITIES } from '../cities'
import { DEFAULT_ERROR_MESSAGE } from '../messages'
import { ErrorMessage } from './ErrorMessage'

type FieldErrors = {
  city?: boolean
  jobTitle?: boolean
  yearsExperience?: boolean
}

// Returns the validated input, or the fields that failed validation (rules from SPEC.md).
function validate(
  city: string,
  jobTitle: string,
  yearsExperience: string,
): { input: ProfileInput } | { errors: FieldErrors } {
  const errors: FieldErrors = {}
  const trimmedTitle = jobTitle.trim()
  const years = Number(yearsExperience)

  if (!(CITIES as readonly string[]).includes(city)) errors.city = true
  if (trimmedTitle.length < 2 || trimmedTitle.length > 100) errors.jobTitle = true
  if (yearsExperience.trim() === '' || !Number.isInteger(years) || years < 0 || years > 50) {
    errors.yearsExperience = true
  }

  if (Object.keys(errors).length > 0) return { errors }
  return { input: { city, job_title: trimmedTitle, years_experience: years } }
}

const errorText = (hasError: boolean | undefined) => (hasError ? DEFAULT_ERROR_MESSAGE : undefined)

// Profile fields (city, target job title, years of experience). Used by Create Account and Settings.
export function ProfileForm({
  initial,
  submitLabel,
  onSaved,
}: {
  initial?: ProfileInput
  submitLabel: string
  onSaved: () => void
}) {
  const [city, setCity] = useState(initial?.city ?? '')
  const [jobTitle, setJobTitle] = useState(initial?.job_title ?? '')
  const [yearsExperience, setYearsExperience] = useState(
    initial ? String(initial.years_experience) : '',
  )
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [saveProfile, { isLoading, isError }] = useSaveProfileMutation()

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = validate(city, jobTitle, yearsExperience)
    if ('errors' in result) {
      setFieldErrors(result.errors)
      return
    }
    setFieldErrors({})
    try {
      await saveProfile(result.input).unwrap()
      onSaved()
    } catch {
      // Shown via isError.
    }
  }

  return (
    <Stack component="form" spacing={2} onSubmit={handleSubmit} noValidate>
      <TextField
        select
        label="City"
        value={city}
        onChange={(e) => setCity(e.target.value)}
        error={fieldErrors.city}
        helperText={errorText(fieldErrors.city)}
        required
        fullWidth
      >
        {CITIES.map((c) => (
          <MenuItem key={c} value={c}>
            {c}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        label="Target job title"
        value={jobTitle}
        onChange={(e) => setJobTitle(e.target.value)}
        error={fieldErrors.jobTitle}
        helperText={errorText(fieldErrors.jobTitle)}
        required
        fullWidth
      />
      <TextField
        label="Years of experience"
        type="number"
        value={yearsExperience}
        onChange={(e) => setYearsExperience(e.target.value)}
        error={fieldErrors.yearsExperience}
        helperText={errorText(fieldErrors.yearsExperience)}
        slotProps={{ htmlInput: { min: 0, max: 50, step: 1 } }}
        required
        fullWidth
      />
      <Button
        type="submit"
        variant="contained"
        loading={isLoading}
        sx={{ alignSelf: 'flex-start' }}
      >
        {submitLabel}
      </Button>
      {isError && <ErrorMessage />}
    </Stack>
  )
}
