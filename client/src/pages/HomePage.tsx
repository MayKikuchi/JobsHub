import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'

import { ApiError, getProfile, type Profile } from '../api/profile'
import { ErrorMessage } from '../components/ErrorMessage'

export function HomePage() {
  const navigate = useNavigate()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [hasError, setHasError] = useState(false)

  useEffect(() => {
    // Ignore results that arrive after this component unmounts (or after React
    // StrictMode's dev-only double-run of effects), so we never set stale state.
    let ignore = false

    getProfile()
      .then((p) => {
        if (!ignore) setProfile(p)
      })
      .catch((error: unknown) => {
        if (ignore) return
        if (error instanceof ApiError && error.status === 404) {
          navigate('/', { replace: true }) // SPEC: no profile → back to landing
        } else {
          setHasError(true)
        }
      })

    return () => {
      ignore = true
    }
  }, [navigate])

  if (hasError) {
    return (
      <main className="page">
        <ErrorMessage />
      </main>
    )
  }

  if (profile === null) {
    return (
      <main className="page">
        <p>Loading…</p>
      </main>
    )
  }

  return (
    <main className="page">
      <h1>Welcome back</h1>
      <section className="card" aria-label="Your profile">
        <dl>
          <dt>City</dt>
          <dd>{profile.city}</dd>
          <dt>Target job title</dt>
          <dd>{profile.job_title}</dd>
          <dt>Years of experience</dt>
          <dd>{profile.years_experience}</dd>
        </dl>
      </section>
      <section aria-label="Job listings">
        <h2>Job listings</h2>
        <p className="muted">Job listings coming soon.</p>
      </section>
    </main>
  )
}
