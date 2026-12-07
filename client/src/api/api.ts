// The app's single RTK Query API ("API slice"). Every server endpoint is defined here;
// components use the generated hooks and never fetch directly.
import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react'

export type Profile = {
  id: number
  city: string
  job_title: string
  years_experience: number
  created_at: string
  updated_at: string
}

export type ProfileInput = Pick<Profile, 'city' | 'job_title' | 'years_experience'>

export const api = createApi({
  reducerPath: 'api',
  // Relative URL: Vite proxies /api to the FastAPI server in dev (see vite.config.ts).
  baseQuery: fetchBaseQuery({ baseUrl: '/api' }),
  // Tags link queries to mutations: saving the profile marks cached profile data as stale.
  tagTypes: ['Profile'],
  endpoints: (build) => ({
    getProfile: build.query<Profile, void>({
      query: () => '/profile',
      providesTags: ['Profile'],
    }),
    saveProfile: build.mutation<Profile, ProfileInput>({
      query: (body) => ({ url: '/profile', method: 'PUT', body }),
      invalidatesTags: ['Profile'],
    }),
  }),
})

// Hooks are generated from the endpoint names: getProfile → useGetProfileQuery, etc.
export const { useGetProfileQuery, useLazyGetProfileQuery, useSaveProfileMutation } = api

// True when an RTK Query error is an HTTP 404.
export function isNotFoundError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 404
}
