import Button from '@mui/material/Button'
import MenuItem from '@mui/material/MenuItem'
import Stack from '@mui/material/Stack'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'

import { useSaveProfileMutation, type ProfileInput } from '../api/api'
import { CITIES } from '../cities'
import { ErrorMessage } from '../components/ErrorMessage'
import { PageContainer } from '../components/PageContainer'
import { DEFAULT_ERROR_MESSAGE } from '../messages'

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

// MUI TextField shows field errors via `error` (red styling + aria-invalid) and `helperText`.
const errorText = (hasError: boolean | undefined) => (hasError ? DEFAULT_ERROR_MESSAGE : undefined)

export function CreateAccountPage() {
  const navigate = useNavigate()
  const [city, setCity] = useState('')
  const [jobTitle, setJobTitle] = useState('')
  const [yearsExperience, setYearsExperience] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  // Mutation hook: returns a trigger function plus request state.
  const [saveProfile, { isLoading: isSubmitting, isError: hasSubmitError }] =
    useSaveProfileMutation()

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
      navigate('/home')
    } catch {
      // Error is shown via `hasSubmitError` below.
    }
  }

  return (
    <PageContainer>
      <Stack spacing={3}>
        <Typography variant="h4" component="h1" color="primary.dark">
          Create account
        </Typography>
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

          <Button type="submit" variant="contained" loading={isSubmitting}>
            Create account
          </Button>
          {hasSubmitError && <ErrorMessage />}
        </Stack>
      </Stack>
    </PageContainer>
  )
}
