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

export type Link = { label: string; url: string }
export type Experience = {
  company: string
  title: string
  location: string
  progression: string // promotions within the job, e.g. 'Associate SE (Jul 2021) → SE I (Feb 2022)'
  start: string
  end: string
  bullets: string[]
}
export type Education = {
  school: string
  degree: string
  location: string
  start: string
  end: string
  details: string[]
}
export type ResumeData = {
  name: string
  email: string
  phone: string
  location: string
  links: Link[]
  summary: string
  experience: Experience[]
  education: Education[]
  skills: { category: string; items: string[] }[]
  projects: { name: string; link: string; bullets: string[] }[]
  certifications: string[]
}
export type CoverLetter = { greeting: string; paragraphs: string[]; closing: string }
export type ResumeSummary = {
  id: number
  name: string
  is_default: boolean
  source_filename: string // '' = made in JobsHub
  parsed: boolean // false = uploaded as-is: original file only, not editable until converted
  original_media_type: string // '' = no uploaded file kept
  created_at: string
  updated_at: string
}
export type Resume = ResumeSummary & { data: ResumeData | null; additional_context: string }
export type ResumeInput = { name: string; data: ResumeData; additional_context: string }
export type DocumentFileInfo = {
  name: string
  download_name: string
  media_type: string
  size: number
  updated_at: string
}
export type JobDocuments = {
  resume: ResumeData
  cover_letter: CoverLetter
  keyword_report: { matched: string[]; missing: string[] }
  notes: string
  files: DocumentFileInfo[]
  updated_at: string
}

export type User = { id: number; username: string }
export type SignupInput = ProfileInput & { username: string; password: string }

export const api = createApi({
  reducerPath: 'api',
  // Relative URL: Vite proxies /api to the FastAPI server in dev (see vite.config.ts).
  baseQuery: fetchBaseQuery({ baseUrl: '/api' }),
  // Tags link queries to mutations: saving the profile marks cached profile data as stale.
  tagTypes: ['Me', 'Profile', 'Job', 'Resume', 'JobDocuments'],
  endpoints: (build) => ({
    // Auth: the server sets/clears an httpOnly session cookie; the browser sends it automatically.
    getMe: build.query<User, void>({
      query: () => '/auth/me',
      providesTags: ['Me'],
    }),
    login: build.mutation<User, { username: string; password: string }>({
      query: (body) => ({ url: '/auth/login', method: 'POST', body }),
      invalidatesTags: ['Me', 'Profile', 'Job', 'Resume', 'JobDocuments'],
    }),
    signup: build.mutation<User, SignupInput>({
      query: (body) => ({ url: '/auth/signup', method: 'POST', body }),
      invalidatesTags: ['Me', 'Profile', 'Job', 'Resume', 'JobDocuments'],
    }),
    logout: build.mutation<void, void>({
      query: () => ({ url: '/auth/logout', method: 'POST' }),
    }),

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

    // Resumes: a user has several; one is the default that tailoring uses unless another is picked.
    listResumes: build.query<ResumeSummary[], void>({
      query: () => '/resumes',
      providesTags: (resumes) => [
        { type: 'Resume', id: 'LIST' },
        ...(resumes ?? []).map((r) => ({ type: 'Resume' as const, id: r.id })),
      ],
    }),
    getResume: build.query<Resume, number>({
      query: (id) => `/resumes/${id}`,
      providesTags: (_r, _error, id) => [{ type: 'Resume', id }],
    }),
    createResume: build.mutation<Resume, ResumeInput>({
      query: (body) => ({ url: '/resumes', method: 'POST', body }),
      invalidatesTags: [{ type: 'Resume', id: 'LIST' }],
    }),
    // parse: true = Claude converts it to editable data; false = keep the file as-is.
    uploadResume: build.mutation<Resume, { file: File; name?: string; parse: boolean }>({
      query: ({ file, name, parse }) => {
        const body = new FormData()
        body.append('file', file)
        body.append('parse', String(parse))
        if (name) body.append('name', name)
        return { url: '/resumes/upload', method: 'POST', body }
      },
      invalidatesTags: [{ type: 'Resume', id: 'LIST' }],
    }),
    updateResume: build.mutation<Resume, { id: number; changes: Partial<ResumeInput> }>({
      query: ({ id, changes }) => ({ url: `/resumes/${id}`, method: 'PATCH', body: changes }),
      invalidatesTags: (_r, _error, { id }) => [
        { type: 'Resume', id },
        { type: 'Resume', id: 'LIST' },
      ],
    }),
    // Claude converts an as-is upload into editable data.
    convertResume: build.mutation<Resume, number>({
      query: (id) => ({ url: `/resumes/${id}/convert`, method: 'POST' }),
      invalidatesTags: (_r, _error, id) => [
        { type: 'Resume', id },
        { type: 'Resume', id: 'LIST' },
      ],
    }),
    // Changes the flag on two resumes, so refresh them all.
    setDefaultResume: build.mutation<Resume, number>({
      query: (id) => ({ url: `/resumes/${id}/default`, method: 'POST' }),
      invalidatesTags: ['Resume'],
    }),
    deleteResume: build.mutation<void, number>({
      query: (id) => ({ url: `/resumes/${id}`, method: 'DELETE' }),
      invalidatesTags: ['Resume'],
    }),
    // Renders unsaved resume data to a PDF. Returns an object URL (a string, so it can live in
    // the Redux store); the caller revokes it with URL.revokeObjectURL when done.
    previewResumePdf: build.mutation<string, ResumeData>({
      query: (body) => ({
        url: '/resumes/preview.pdf',
        method: 'POST',
        body,
        responseHandler: async (response) =>
          response.ok ? URL.createObjectURL(await response.blob()) : response.json(),
      }),
    }),

    getJobDocuments: build.query<JobDocuments, number>({
      query: (jobId) => `/jobs/${jobId}/documents`,
      providesTags: (_docs, _error, jobId) => [{ type: 'JobDocuments', id: jobId }],
    }),
    // resumeId omitted = tailor from the default resume.
    generateJobDocuments: build.mutation<JobDocuments, { jobId: number; resumeId?: number }>({
      query: ({ jobId, resumeId }) => ({
        url: `/jobs/${jobId}/documents`,
        method: 'POST',
        body: resumeId === undefined ? undefined : { resume_id: resumeId },
      }),
      invalidatesTags: (_docs, _error, { jobId }) => [{ type: 'JobDocuments', id: jobId }],
    }),
    saveJobDocuments: build.mutation<
      JobDocuments,
      { jobId: number; resume: ResumeData; cover_letter: CoverLetter }
    >({
      query: ({ jobId, ...body }) => ({ url: `/jobs/${jobId}/documents`, method: 'PUT', body }),
      invalidatesTags: (_docs, _error, { jobId }) => [{ type: 'JobDocuments', id: jobId }],
    }),
  }),
})

// Hooks are generated from the endpoint names: getProfile → useGetProfileQuery, etc.
export const {
  useGetMeQuery,
  useLoginMutation,
  useSignupMutation,
  useLogoutMutation,
  useGetProfileQuery,
  useLazyGetProfileQuery,
  useSaveProfileMutation,
  useListJobsQuery,
  useGetJobQuery,
  useSaveJobMutation,
  useUpdateJobMutation,
  useDeleteJobMutation,
  useListResumesQuery,
  useGetResumeQuery,
  useLazyGetResumeQuery,
  useCreateResumeMutation,
  useUploadResumeMutation,
  useUpdateResumeMutation,
  useConvertResumeMutation,
  useSetDefaultResumeMutation,
  useDeleteResumeMutation,
  usePreviewResumePdfMutation,
  useGetJobDocumentsQuery,
  useGenerateJobDocumentsMutation,
  useSaveJobDocumentsMutation,
} = api

// True when an RTK Query error is an HTTP 401.
export function isUnauthorizedError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 401
}

// True when an RTK Query error is an HTTP 404.
export function isNotFoundError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 404
}

// Server-written, user-facing error text (e.g. "Add ANTHROPIC_API_KEY to server/.env") when present.
export function errorDetail(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'data' in error) {
    const data = (error as { data: unknown }).data
    if (typeof data === 'object' && data !== null && 'detail' in data) {
      const detail = (data as { detail: unknown }).detail
      if (typeof detail === 'string') return detail
    }
  }
  return undefined
}
