import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'

import { useSaveProfileMutation, type ProfileInput } from '../api/api'
import { CITIES } from '../cities'
import { Button } from '../components/Button'
import { ErrorMessage } from '../components/ErrorMessage'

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

export function CreateAccountPage() {
  const navigate = useNavigate()
  const [city, setCity] = useState('')
  const [jobTitle, setJobTitle] = useState('')
  const [yearsExperience, setYearsExperience] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  // Mutation hook: returns a trigger function plus request state (replaces useState flags).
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
    <main className="page">
      <h1>Create account</h1>
      <form className="form" onSubmit={handleSubmit} noValidate>
        <label className="field">
          <span>City</span>
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            aria-invalid={fieldErrors.city}
            aria-describedby={fieldErrors.city ? 'city-error' : undefined}
          >
            <option value="">Select a city</option>
            {CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        {fieldErrors.city && <ErrorMessage id="city-error" />}

        <label className="field">
          <span>Target job title</span>
          <input
            type="text"
            value={jobTitle}
            onChange={(e) => setJobTitle(e.target.value)}
            aria-invalid={fieldErrors.jobTitle}
            aria-describedby={fieldErrors.jobTitle ? 'job-title-error' : undefined}
          />
        </label>
        {fieldErrors.jobTitle && <ErrorMessage id="job-title-error" />}

        <label className="field">
          <span>Years of experience</span>
          <input
            type="number"
            min={0}
            max={50}
            step={1}
            value={yearsExperience}
            onChange={(e) => setYearsExperience(e.target.value)}
            aria-invalid={fieldErrors.yearsExperience}
            aria-describedby={fieldErrors.yearsExperience ? 'years-error' : undefined}
          />
        </label>
        {fieldErrors.yearsExperience && <ErrorMessage id="years-error" />}

        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Creating…' : 'Create account'}
        </Button>
        {hasSubmitError && <ErrorMessage />}
      </form>
    </main>
  )
}
