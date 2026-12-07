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

export type JobStatus = 'saved' | 'applied' | 'interviewing' | 'offer' | 'rejected' | 'archived'

export type ApplyLink = { label: string; url: string }

export type Job = {
  id: number
  source: string
  url: string
  title: string
  company: string
  location: string | null
  description: string
  salary: string | null
  employment_type: string | null
  posted_label: string | null
  apply_links: ApplyLink[]
  status: JobStatus
  applied_at: string | null
  notes: string
  created_at: string
  updated_at: string
}

export type JobInput = {
  source?: string
  url: string
  title: string
  company: string
  location?: string | null
  description?: string
}

export type JobUpdate = Partial<
  Pick<Job, 'status' | 'notes' | 'title' | 'company' | 'location' | 'description'>
>

export type JobSaveResult = { job: Job; created: boolean }

export const api = createApi({
  reducerPath: 'api',
  // Relative URL: Vite proxies /api to the FastAPI server in dev (see vite.config.ts).
  baseQuery: fetchBaseQuery({ baseUrl: '/api' }),
  // Tags link queries to mutations: saving the profile marks cached profile data as stale.
  tagTypes: ['Profile', 'Job'],
  endpoints: (build) => ({
    getProfile: build.query<Profile, void>({
      query: () => '/profile',
      providesTags: ['Profile'],
    }),
    saveProfile: build.mutation<Profile, ProfileInput>({
      query: (body) => ({ url: '/profile', method: 'PUT', body }),
      invalidatesTags: ['Profile'],
    }),

    // `undefined` = all jobs except archived (server default).
    listJobs: build.query<Job[], JobStatus | undefined>({
      query: (status) => ({ url: '/jobs', params: status ? { status } : undefined }),
      providesTags: (jobs) => [
        { type: 'Job', id: 'LIST' },
        ...(jobs ?? []).map((job) => ({ type: 'Job' as const, id: job.id })),
      ],
    }),
    getJob: build.query<Job, number>({
      query: (id) => `/jobs/${id}`,
      providesTags: (_job, _error, id) => [{ type: 'Job', id }],
    }),
    saveJob: build.mutation<JobSaveResult, JobInput>({
      query: (body) => ({ url: '/jobs', method: 'POST', body }),
      invalidatesTags: [{ type: 'Job', id: 'LIST' }],
    }),
    updateJob: build.mutation<Job, { id: number; changes: JobUpdate }>({
      query: ({ id, changes }) => ({ url: `/jobs/${id}`, method: 'PATCH', body: changes }),
      invalidatesTags: (_job, _error, { id }) => [
        { type: 'Job', id },
        { type: 'Job', id: 'LIST' },
      ],
    }),
    deleteJob: build.mutation<void, number>({
      query: (id) => ({ url: `/jobs/${id}`, method: 'DELETE' }),
      invalidatesTags: (_result, _error, id) => [
        { type: 'Job', id },
        { type: 'Job', id: 'LIST' },
      ],
    }),
  }),
})

// Hooks are generated from the endpoint names: getProfile → useGetProfileQuery, etc.
export const {
  useGetProfileQuery,
  useLazyGetProfileQuery,
  useSaveProfileMutation,
  useListJobsQuery,
  useGetJobQuery,
  useSaveJobMutation,
  useUpdateJobMutation,
  useDeleteJobMutation,
} = api

// True when an RTK Query error is an HTTP 404.
export function isNotFoundError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 404
}
