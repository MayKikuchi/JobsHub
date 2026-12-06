// Client-side API for the single user profile (see SPEC.md → API).
//
// TODO: Remove the mock data below and call the real server endpoints
// (GET /api/profile, PUT /api/profile) once the backend + Vite proxy are set up.
// Pages only call getProfile/saveProfile, so this file is the only thing to change.

export type Profile = {
  id: number
  city: string
  job_title: string
  years_experience: number
  created_at: string
  updated_at: string
}

export type ProfileInput = Pick<Profile, 'city' | 'job_title' | 'years_experience'>

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

// TODO: Remove mock data. Set to `null` to simulate "no profile exists" (GET → 404).
let MOCK_PROFILE: Profile | null = {
  id: 1,
  city: 'Vancouver, Canada',
  job_title: 'Software Engineer',
  years_experience: 5,
  created_at: '2026-12-06T00:00:00Z',
  updated_at: '2026-12-06T00:00:00Z',
}

// TODO: Remove with the mock data. Simulates network latency so loading states are visible.
const MOCK_DELAY_MS = 300
const delay = () => new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS))

export async function getProfile(): Promise<Profile> {
  await delay()
  if (MOCK_PROFILE === null) {
    throw new ApiError(404, 'Profile not found')
  }
  return MOCK_PROFILE
}

export async function saveProfile(input: ProfileInput): Promise<Profile> {
  await delay()
  const now = new Date().toISOString()
  MOCK_PROFILE = {
    id: 1,
    ...input,
    created_at: now,
    updated_at: now,
  }
  return MOCK_PROFILE
}
