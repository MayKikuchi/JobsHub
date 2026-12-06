// The app's single RTK Query API ("API slice"). Every server endpoint is defined here;
// components use the generated hooks and never fetch directly.
//
// TODO: Remove the mock data below and call the real server once the backend + Vite proxy
// are set up:
//   1. baseQuery → fetchBaseQuery({ baseUrl: '/api' })
//   2. each endpoint's `queryFn` → the `query` shown in its TODO
// Pages only use the exported hooks, so they won't need to change.
import { createApi, fakeBaseQuery, type FetchBaseQueryError } from '@reduxjs/toolkit/query/react'

export type Profile = {
  id: number
  city: string
  job_title: string
  years_experience: number
  created_at: string
  updated_at: string
}

export type ProfileInput = Pick<Profile, 'city' | 'job_title' | 'years_experience'>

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

export const api = createApi({
  reducerPath: 'api',
  // Mock errors use the same shape fetchBaseQuery returns ({ status, data }), so error
  // handling in pages keeps working after the swap to the real API.
  baseQuery: fakeBaseQuery<FetchBaseQueryError>(),
  // Tags link queries to mutations: saving the profile marks cached profile data as stale.
  tagTypes: ['Profile'],
  endpoints: (build) => ({
    getProfile: build.query<Profile, void>({
      // TODO: replace with `query: () => '/profile'`
      async queryFn() {
        await delay()
        if (MOCK_PROFILE === null) {
          return { error: { status: 404, data: 'Profile not found' } }
        }
        return { data: MOCK_PROFILE }
      },
      providesTags: ['Profile'],
    }),
    saveProfile: build.mutation<Profile, ProfileInput>({
      // TODO: replace with `query: (body) => ({ url: '/profile', method: 'PUT', body })`
      async queryFn(input) {
        await delay()
        const now = new Date().toISOString()
        MOCK_PROFILE = { id: 1, ...input, created_at: now, updated_at: now }
        return { data: MOCK_PROFILE }
      },
      invalidatesTags: ['Profile'],
    }),
  }),
})

// Hooks are generated from the endpoint names: getProfile → useGetProfileQuery, etc.
export const { useGetProfileQuery, useLazyGetProfileQuery, useSaveProfileMutation } = api

// True when an RTK Query error is an HTTP 404 (works for mock and real fetchBaseQuery errors).
export function isNotFoundError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 404
}
