import { Navigate } from 'react-router'

import { isNotFoundError, useGetProfileQuery } from '../api/api'
import { ErrorMessage } from '../components/ErrorMessage'

export function HomePage() {
  // RTK Query fetches on mount, caches the result, and tracks loading/error state.
  // It also ignores results after unmount, so no useEffect cleanup flag is needed.
  const { data: profile, error, isLoading } = useGetProfileQuery()

  if (isLoading) {
    return (
      <main className="page">
        <p>Loading…</p>
      </main>
    )
  }

  if (isNotFoundError(error)) {
    return <Navigate to="/" replace /> // SPEC: no profile → back to landing
  }

  if (error || !profile) {
    return (
      <main className="page">
        <ErrorMessage />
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
