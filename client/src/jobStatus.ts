import type { JobStatus } from './api/api'

type ChipColor = 'default' | 'primary' | 'secondary' | 'success' | 'error' | 'info' | 'warning'

export const JOB_STATUSES: { value: JobStatus; label: string; color: ChipColor }[] = [
  { value: 'saved', label: 'Saved', color: 'default' },
  { value: 'applied', label: 'Applied', color: 'primary' },
  { value: 'interviewing', label: 'Interviewing', color: 'secondary' },
  { value: 'offer', label: 'Offer', color: 'success' },
  { value: 'rejected', label: 'Rejected', color: 'error' },
  { value: 'archived', label: 'Archived', color: 'default' },
]

export function statusInfo(status: JobStatus) {
  return JOB_STATUSES.find((s) => s.value === status) ?? JOB_STATUSES[0]
}

export function formatDate(iso: string | null): string {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}
