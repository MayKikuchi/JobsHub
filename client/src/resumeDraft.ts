// Form state for the Make Resume wizard, and conversion to/from the server's ResumeData.
// The draft keeps blank rows (e.g. 3 empty bullets per job) so the form can show them;
// resumeFromDraft trims everything and drops what's empty.
import type { ResumeData } from './api/api'

// Set by the template: 3 bullets per job reads well and fits one page with ~3 roles.
export const BULLETS_PER_JOB = 3
export const BULLETS_PER_PROJECT = 2

export type DraftJob = {
  title: string
  company: string
  location: string
  progression: string
  start: string
  end: string
  bullets: string[]
}
export type DraftProject = { name: string; link: string; bullets: string[] }
export type DraftEducation = {
  degree: string
  school: string
  location: string
  start: string
  end: string
  details: string // one per line
}
export type DraftSkillGroup = { category: string; items: string } // comma-separated
export type Draft = {
  resumeName: string
  name: string
  email: string
  phone: string
  location: string
  links: { label: string; url: string }[]
  summary: string
  experience: DraftJob[]
  projects: DraftProject[]
  education: DraftEducation[]
  skills: DraftSkillGroup[]
  certifications: string // one per line
  additionalContext: string
}

export const STEPS = [
  { id: 'start', label: 'Start' },
  { id: 'contact', label: 'Contact' },
  { id: 'summary', label: 'Summary' },
  { id: 'experience', label: 'Experience' },
  { id: 'projects', label: 'Projects' },
  { id: 'education', label: 'Education' },
  { id: 'skills', label: 'Skills' },
  { id: 'review', label: 'Review' },
] as const
export type StepId = (typeof STEPS)[number]['id']

const pad = (values: string[], length: number) =>
  values.length >= length ? values : [...values, ...Array(length - values.length).fill('')]

export const emptyJob = (): DraftJob => ({
  title: '',
  company: '',
  location: '',
  progression: '',
  start: '',
  end: '',
  bullets: pad([], BULLETS_PER_JOB),
})
export const emptyProject = (): DraftProject => ({
  name: '',
  link: '',
  bullets: pad([], BULLETS_PER_PROJECT),
})
export const emptyEducation = (): DraftEducation => ({
  degree: '',
  school: '',
  location: '',
  start: '',
  end: '',
  details: '',
})

const DEFAULT_SKILL_GROUPS = ['Languages', 'Frameworks & libraries', 'Tools & cloud', 'Databases']

export function blankDraft(contactFrom?: ResumeData): Draft {
  return {
    resumeName: '',
    name: contactFrom?.name ?? '',
    email: contactFrom?.email ?? '',
    phone: contactFrom?.phone ?? '',
    location: contactFrom?.location ?? '',
    links: contactFrom?.links.length
      ? contactFrom.links.map((l) => ({ ...l }))
      : [
          { label: 'LinkedIn', url: '' },
          { label: 'GitHub', url: '' },
        ],
    summary: '',
    experience: [emptyJob()],
    projects: [],
    education: [emptyEducation()],
    skills: DEFAULT_SKILL_GROUPS.map((category) => ({ category, items: '' })),
    certifications: '',
    additionalContext: '',
  }
}

export function draftFromResume(
  resumeName: string,
  data: ResumeData,
  additionalContext: string,
): Draft {
  return {
    resumeName,
    name: data.name,
    email: data.email,
    phone: data.phone,
    location: data.location,
    links: data.links.map((l) => ({ ...l })),
    summary: data.summary,
    experience: data.experience.length
      ? data.experience.map((j) => ({
          ...j,
          progression: j.progression ?? '',
          bullets: pad(j.bullets, BULLETS_PER_JOB),
        }))
      : [emptyJob()],
    projects: data.projects.map((p) => ({ ...p, bullets: pad(p.bullets, BULLETS_PER_PROJECT) })),
    education: data.education.length
      ? data.education.map((e) => ({ ...e, details: e.details.join('\n') }))
      : [emptyEducation()],
    skills: data.skills.map((g) => ({ category: g.category, items: g.items.join(', ') })),
    certifications: data.certifications.join('\n'),
    additionalContext,
  }
}

const lines = (text: string) =>
  text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
const nonEmpty = (values: string[]) => values.map((v) => v.trim()).filter(Boolean)
const isBlank = (obj: Record<string, string | string[]>) =>
  Object.values(obj).every((v) => (Array.isArray(v) ? nonEmpty(v).length === 0 : !v.trim()))

export function resumeFromDraft(d: Draft): ResumeData {
  return {
    name: d.name.trim(),
    email: d.email.trim(),
    phone: d.phone.trim(),
    location: d.location.trim(),
    links: d.links
      .filter((l) => l.url.trim())
      .map((l) => ({ label: l.label.trim(), url: l.url.trim() })),
    summary: d.summary.trim(),
    experience: d.experience
      .filter((j) => !isBlank(j))
      .map((j) => ({
        title: j.title.trim(),
        company: j.company.trim(),
        location: j.location.trim(),
        progression: j.progression.trim(),
        start: j.start.trim(),
        end: j.end.trim(),
        bullets: nonEmpty(j.bullets),
      })),
    projects: d.projects
      .filter((p) => !isBlank(p))
      .map((p) => ({ name: p.name.trim(), link: p.link.trim(), bullets: nonEmpty(p.bullets) })),
    education: d.education
      .filter((e) => !isBlank(e))
      .map((e) => ({
        degree: e.degree.trim(),
        school: e.school.trim(),
        location: e.location.trim(),
        start: e.start.trim(),
        end: e.end.trim(),
        details: lines(e.details),
      })),
    skills: d.skills
      .map((g) => ({
        category: g.category.trim(),
        items: g.items
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      }))
      .filter((g) => g.category && g.items.length > 0),
    certifications: lines(d.certifications),
  }
}

// What must be fixed before leaving a step. Empty = OK.
export function stepProblems(step: StepId, d: Draft): string[] {
  const problems: string[] = []
  if (step === 'start' && !d.resumeName.trim()) problems.push('Give this resume a name.')
  if (step === 'contact') {
    if (!d.name.trim()) problems.push('Add your name.')
    if (!/^\S+@\S+\.\S+$/.test(d.email.trim())) problems.push('Add a valid email.')
  }
  if (step === 'experience') {
    d.experience.forEach((j, i) => {
      if (!isBlank(j) && (!j.title.trim() || !j.company.trim() || !j.start.trim()))
        problems.push(`Job ${i + 1} needs a title, company, and start date.`)
    })
  }
  if (step === 'projects') {
    d.projects.forEach((p, i) => {
      if (!isBlank(p) && !p.name.trim()) problems.push(`Project ${i + 1} needs a name.`)
    })
  }
  if (step === 'education') {
    d.education.forEach((e, i) => {
      if (!isBlank(e) && !e.school.trim()) problems.push(`Education ${i + 1} needs a school.`)
    })
  }
  return problems
}

// Drag-to-reorder: the index under the pointer. Each item owns the space down to its bottom edge
// (including the gap above it), so moving up one only needs the pointer over the item above.
export function dropTargetIndex(pointerY: number, bottoms: number[]): number {
  const i = bottoms.findIndex((bottom) => pointerY < bottom)
  return i === -1 ? bottoms.length - 1 : i
}
