import Alert from '@mui/material/Alert'
import Box from '@mui/material/Box'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import FormControlLabel from '@mui/material/FormControlLabel'
import Paper from '@mui/material/Paper'
import Radio from '@mui/material/Radio'
import RadioGroup from '@mui/material/RadioGroup'
import Stack from '@mui/material/Stack'
import Step from '@mui/material/Step'
import StepButton from '@mui/material/StepButton'
import Stepper from '@mui/material/Stepper'
import TextField from '@mui/material/TextField'
import Typography from '@mui/material/Typography'
import useMediaQuery from '@mui/material/useMediaQuery'
import { useTheme } from '@mui/material/styles'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import {
  errorDetail,
  useCreateResumeMutation,
  useGetResumeQuery,
  useLazyGetResumeQuery,
  useListResumesQuery,
  usePreviewResumePdfMutation,
  useUpdateResumeMutation,
  type Resume,
} from '../api/api'
import {
  BULLETS_PER_JOB,
  BULLETS_PER_PROJECT,
  STEPS,
  blankDraft,
  draftFromResume,
  emptyEducation,
  emptyJob,
  emptyProject,
  dropTargetIndex,
  resumeFromDraft,
  stepProblems,
  type Draft,
} from '../resumeDraft'
import { ErrorMessage } from './ErrorMessage'
import { PdfPreview } from './PdfPreview'

function Hint({ children }: { children: ReactNode }) {
  return (
    <Typography variant="body2" color="text.secondary">
      {children}
    </Typography>
  )
}

// One text field per bullet, plus add/remove and reordering. Drag a bullet by its handle (native
// HTML drag and drop, no library), or focus the handle and use the arrow keys.
// `suggested` is the template's recommended count.
function BulletFields({
  label,
  values,
  suggested,
  onChange,
}: {
  label: string
  values: string[]
  suggested: number
  onChange: (values: string[]) => void
}) {
  const filled = values.filter((v) => v.trim()).length
  const [dragFrom, setDragFrom] = useState<number | null>(null)
  // Where the dragged bullet would land (its new index).
  const [target, setTarget] = useState<number | null>(null)
  const handles = useRef<(HTMLElement | null)[]>([])
  const rows = useRef<(HTMLElement | null)[]>([])

  const reorder = (from: number, to: number) => {
    if (to < 0 || to >= values.length || from === to) return
    onChange(move(values, from, to))
  }
  const endDrag = () => {
    setDragFrom(null)
    setTarget(null)
  }

  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2">
        {label}{' '}
        <Box component="span" sx={{ color: 'text.secondary', fontWeight: 'normal' }}>
          ({filled} of {suggested} suggested · drag ⋮⋮ to reorder)
        </Box>
      </Typography>
      {/* The whole list is one drop zone (gaps included), so a drop is never missed. */}
      <Stack
        spacing={1}
        onDragOver={(e) => {
          if (dragFrom === null) return
          e.preventDefault() // allow dropping
          e.dataTransfer.dropEffect = 'move' // text boxes would otherwise default to "copy text"
          const bottoms = rows.current
            .slice(0, values.length)
            .map((row) => (row ? row.getBoundingClientRect().bottom : Infinity))
          setTarget(dropTargetIndex(e.clientY, bottoms))
        }}
        onDrop={(e) => {
          e.preventDefault() // don't let a text box insert the dragged data
          if (dragFrom !== null && target !== null) reorder(dragFrom, target)
          endDrag()
        }}
      >
        {values.map((value, i) => {
          return (
            <Stack
              key={i}
              ref={(el: HTMLElement | null) => {
                rows.current[i] = el
              }}
              direction="row"
              spacing={1}
              sx={{
                alignItems: 'flex-start',
                borderRadius: 1,
                opacity: dragFrom === i ? 0.5 : 1,
                // A line on the side the bullet will land: above when moving up, below when down.
                boxShadow: (theme) =>
                  dragFrom !== null && target === i && target !== dragFrom
                    ? `0 ${target < dragFrom ? -5 : 5}px 0 -2px ${theme.palette.primary.main}`
                    : 'none',
              }}
            >
              <Box
                component="span"
                ref={(el: HTMLElement | null) => {
                  handles.current[i] = el
                }}
                role="button"
                tabIndex={0}
                draggable
                aria-label={`Move bullet ${i + 1}. Use the up and down arrow keys.`}
                title="Drag to reorder"
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = 'move'
                  e.dataTransfer.setData('text/plain', String(i)) // Firefox needs data to start a drag
                  const row = e.currentTarget.parentElement
                  if (row) {
                    // Drag a picture of the whole row, held where it was grabbed.
                    const r = row.getBoundingClientRect()
                    e.dataTransfer.setDragImage(row, e.clientX - r.left, e.clientY - r.top)
                  }
                  // Chrome can cancel a drag if the page re-renders during dragstart; update next tick.
                  setTimeout(() => setDragFrom(i), 0)
                }}
                onDragEnd={endDrag}
                onKeyDown={(e) => {
                  const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : null
                  if (to === null || to < 0 || to >= values.length) return
                  e.preventDefault()
                  reorder(i, to)
                  requestAnimationFrame(() => handles.current[to]?.focus()) // keep focus on the moved bullet
                }}
                sx={{
                  px: 0.5,
                  pt: 1,
                  color: 'text.secondary',
                  cursor: 'grab',
                  userSelect: 'none',
                  letterSpacing: '-0.3em',
                  borderRadius: 1,
                  '&:hover': { color: 'text.primary' },
                  '&:focus-visible': {
                    outline: 2,
                    outlineColor: 'primary.main',
                    outlineStyle: 'solid',
                  },
                }}
              >
                ⋮⋮
              </Box>
              <TextField
                label={`Bullet ${i + 1}`}
                value={value}
                onChange={(e) => onChange(values.map((v, j) => (j === i ? e.target.value : v)))}
                multiline
                size="small"
                fullWidth
              />
              <Button
                size="small"
                color="inherit"
                aria-label={`Remove bullet ${i + 1}`}
                onClick={() => onChange(values.filter((_v, j) => j !== i))}
              >
                Remove
              </Button>
            </Stack>
          )
        })}
      </Stack>
      <Box>
        <Button size="small" onClick={() => onChange([...values, ''])}>
          Add bullet
        </Button>
      </Box>
    </Stack>
  )
}

// A card for one repeated entry (a job, a project, a school) with reorder/remove actions.
function EntryCard({
  title,
  index,
  count,
  onMove,
  onRemove,
  children,
}: {
  title: string
  index: number
  count: number
  onMove: (to: number) => void
  onRemove: () => void
  children: ReactNode
}) {
  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack spacing={2}>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Typography variant="subtitle1" sx={{ flexGrow: 1 }}>
            {title}
          </Typography>
          <Button size="small" disabled={index === 0} onClick={() => onMove(index - 1)}>
            Move up
          </Button>
          <Button size="small" disabled={index === count - 1} onClick={() => onMove(index + 1)}>
            Move down
          </Button>
          <Button size="small" color="error" onClick={onRemove}>
            Remove
          </Button>
        </Stack>
        {children}
      </Stack>
    </Paper>
  )
}

function move<T>(items: T[], from: number, to: number): T[] {
  const copy = [...items]
  const [item] = copy.splice(from, 1)
  copy.splice(to, 0, item)
  return copy
}

const DATE_HELP = "e.g. 'Jan 2021'"

// Make Resume / Edit resume wizard. Steps follow the ATS template's section order.
// `resume` set = editing that resume; otherwise creates a new one.
export function ResumeBuilderDialog({
  open,
  resume,
  onClose,
  onSaved,
}: {
  open: boolean
  resume?: Resume
  onClose: () => void
  onSaved?: (resume: Resume) => void
}) {
  const theme = useTheme()
  const fullScreen = useMediaQuery(theme.breakpoints.down('md'))
  const editing = resume !== undefined

  const { data: resumes = [] } = useListResumesQuery()
  // As-is uploads have no structured data to copy from.
  const copyable = resumes.filter((r) => r.parsed)
  const defaultSummary = resumes.find((r) => r.is_default && r.parsed)
  const { data: defaultResume } = useGetResumeQuery(defaultSummary?.id ?? 0, {
    skip: editing || !defaultSummary,
  })
  const [loadResume, { isFetching: loadingCopy }] = useLazyGetResumeQuery()
  const [create, createState] = useCreateResumeMutation()
  const [update, updateState] = useUpdateResumeMutation()
  const [renderPreview, previewState] = usePreviewResumePdfMutation()

  const [draft, setDraft] = useState<Draft>(() =>
    resume?.data
      ? draftFromResume(resume.name, resume.data, resume.additional_context)
      : blankDraft(),
  )
  const [stepIndex, setStepIndex] = useState(0)
  const [visited, setVisited] = useState(editing ? STEPS.length - 1 : 0)
  const [problems, setProblems] = useState<string[]>([])
  const [startFrom, setStartFrom] = useState<'blank' | number>('blank')
  const [previewUrl, setPreviewUrl] = useState<string>()

  const step = STEPS[stepIndex].id
  const set = (changes: Partial<Draft>) => setDraft((d) => ({ ...d, ...changes }))

  // Free the previous preview's object URL when it's replaced or the dialog closes.
  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    },
    [previewUrl],
  )

  async function goTo(index: number) {
    // Moving forward checks the current step; going back never blocks.
    if (index > stepIndex) {
      const found = stepProblems(step, draft)
      setProblems(found)
      if (found.length > 0) return
      // Blank resumes still get name/contact from the default resume, so they needn't be retyped.
      const defaultData = defaultResume?.data
      if (step === 'start' && startFrom === 'blank' && !editing && defaultData && !draft.name) {
        setDraft((d) => ({ ...blankDraft(defaultData), resumeName: d.resumeName }))
      }
      if (step === 'start' && startFrom !== 'blank') {
        const source = await loadResume(startFrom)
          .unwrap()
          .catch(() => undefined)
        const sourceData = source?.data
        if (!source || !sourceData) {
          setProblems(["Couldn't load that resume. Try again."])
          return
        }
        setDraft((d) => draftFromResume(d.resumeName, sourceData, source.additional_context))
        setStartFrom('blank') // copied once; further edits are kept
      }
    }
    setProblems([])
    setStepIndex(index)
    setVisited((v) => Math.max(v, index))
    if (STEPS[index].id === 'review') {
      setPreviewUrl(
        await renderPreview(resumeFromDraft(draft))
          .unwrap()
          .catch(() => undefined),
      )
    }
  }

  async function save() {
    const body = {
      name: draft.resumeName.trim(),
      data: resumeFromDraft(draft),
      additional_context: draft.additionalContext,
    }
    try {
      const saved = resume
        ? await update({ id: resume.id, changes: body }).unwrap()
        : await create(body).unwrap()
      onSaved?.(saved)
      onClose()
    } catch {
      // Shown below via createState/updateState.error.
    }
  }

  const saveError = createState.error ?? updateState.error
  const saving = createState.isLoading || updateState.isLoading

  return (
    <Dialog
      open={open}
      // Only Cancel closes it, so a stray click outside doesn't lose a half-written resume.
      onClose={(_e, reason) => reason !== 'backdropClick' && onClose()}
      fullScreen={fullScreen}
      maxWidth="md"
      fullWidth
    >
      <DialogTitle>{editing ? `Edit ${resume.name}` : 'Make Resume'}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={3}>
          <Box sx={{ overflowX: 'auto', pb: 1 }}>
            <Stepper nonLinear activeStep={stepIndex} alternativeLabel>
              {STEPS.map((s, i) => (
                <Step key={s.id} completed={i < stepIndex}>
                  <StepButton disabled={i > visited} onClick={() => goTo(i)}>
                    {s.label}
                  </StepButton>
                </Step>
              ))}
            </Stepper>
          </Box>

          {step === 'start' && (
            <Stack spacing={2}>
              <Hint>
                This uses a single-column, ATS-friendly layout: standard section headings, plain
                text, no tables or graphics, so applicant tracking systems and AI screeners can read
                every word.
              </Hint>
              <TextField
                label="Resume name"
                required
                value={draft.resumeName}
                onChange={(e) => set({ resumeName: e.target.value })}
                helperText="Only you see this, e.g. 'Backend' or 'Full-stack'."
                autoFocus
              />
              {!editing && copyable.length > 0 && (
                <RadioGroup
                  value={String(startFrom)}
                  onChange={(e) =>
                    setStartFrom(e.target.value === 'blank' ? 'blank' : Number(e.target.value))
                  }
                >
                  <FormControlLabel
                    value="blank"
                    control={<Radio />}
                    label="Start blank (contact info is filled in from your default resume)"
                  />
                  {copyable.map((r) => (
                    <FormControlLabel
                      key={r.id}
                      value={String(r.id)}
                      control={<Radio />}
                      label={`Copy “${r.name}”${r.is_default ? ' (default)' : ''}`}
                    />
                  ))}
                </RadioGroup>
              )}
            </Stack>
          )}

          {step === 'contact' && (
            <Stack spacing={2}>
              <Hint>
                Put contact details here, not in a header or footer, which some ATSs skip.
              </Hint>
              <TextField
                label="Full name"
                required
                value={draft.name}
                onChange={(e) => set({ name: e.target.value })}
              />
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField
                  label="Email"
                  required
                  type="email"
                  value={draft.email}
                  onChange={(e) => set({ email: e.target.value })}
                  fullWidth
                />
                <TextField
                  label="Phone"
                  value={draft.phone}
                  onChange={(e) => set({ phone: e.target.value })}
                  fullWidth
                />
              </Stack>
              <TextField
                label="Location"
                value={draft.location}
                onChange={(e) => set({ location: e.target.value })}
                helperText="City and province/state, e.g. 'Vancouver, BC'."
              />
              <Typography variant="subtitle2">Links</Typography>
              {draft.links.map((link, i) => (
                <Stack key={i} direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                  <TextField
                    label="Label"
                    size="small"
                    value={link.label}
                    onChange={(e) =>
                      set({
                        links: draft.links.map((l, j) =>
                          j === i ? { ...l, label: e.target.value } : l,
                        ),
                      })
                    }
                    sx={{ minWidth: 140 }}
                  />
                  <TextField
                    label="URL"
                    size="small"
                    value={link.url}
                    onChange={(e) =>
                      set({
                        links: draft.links.map((l, j) =>
                          j === i ? { ...l, url: e.target.value } : l,
                        ),
                      })
                    }
                    fullWidth
                  />
                  <Button
                    size="small"
                    color="inherit"
                    onClick={() => set({ links: draft.links.filter((_l, j) => j !== i) })}
                  >
                    Remove
                  </Button>
                </Stack>
              ))}
              <Box>
                <Button
                  size="small"
                  onClick={() => set({ links: [...draft.links, { label: '', url: '' }] })}
                >
                  Add link
                </Button>
              </Box>
            </Stack>
          )}

          {step === 'summary' && (
            <Stack spacing={2}>
              <Hint>
                2–3 sentences: your role, years of experience, core stack, and what you're best at.
                Tailoring rewrites this per job using the posting's wording.
              </Hint>
              <TextField
                label="Summary"
                multiline
                minRows={4}
                value={draft.summary}
                onChange={(e) => set({ summary: e.target.value })}
              />
            </Stack>
          )}

          {step === 'experience' && (
            <Stack spacing={2}>
              <Hint>
                Most recent first. The template uses {BULLETS_PER_JOB} bullets per role: the
                projects or responsibilities you're proudest of. Start each with a strong verb, name
                the tech, and give a result with a number when you can (e.g. “Cut API latency 40% by
                adding Redis caching”).
              </Hint>
              {draft.experience.map((job, i) => {
                const setJob = (changes: Partial<typeof job>) =>
                  set({
                    experience: draft.experience.map((j, k) =>
                      k === i ? { ...j, ...changes } : j,
                    ),
                  })
                return (
                  <EntryCard
                    key={i}
                    title={
                      job.title || job.company
                        ? `${job.title} ${job.company ? `· ${job.company}` : ''}`
                        : `Job ${i + 1}`
                    }
                    index={i}
                    count={draft.experience.length}
                    onMove={(to) => set({ experience: move(draft.experience, i, to) })}
                    onRemove={() =>
                      set({ experience: draft.experience.filter((_j, k) => k !== i) })
                    }
                  >
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                      <TextField
                        label="Job title"
                        required
                        value={job.title}
                        onChange={(e) => setJob({ title: e.target.value })}
                        fullWidth
                      />
                      <TextField
                        label="Company"
                        required
                        value={job.company}
                        onChange={(e) => setJob({ company: e.target.value })}
                        fullWidth
                      />
                    </Stack>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                      <TextField
                        label="Location"
                        value={job.location}
                        onChange={(e) => setJob({ location: e.target.value })}
                        helperText="City, or 'Remote'"
                        fullWidth
                      />
                      <TextField
                        label="Start"
                        required
                        value={job.start}
                        onChange={(e) => setJob({ start: e.target.value })}
                        helperText={DATE_HELP}
                        fullWidth
                      />
                      <TextField
                        label="End"
                        value={job.end}
                        onChange={(e) => setJob({ end: e.target.value })}
                        helperText="'Present' if current"
                        fullWidth
                      />
                    </Stack>
                    <TextField
                      label="Promotions (optional)"
                      value={job.progression}
                      onChange={(e) => setJob({ progression: e.target.value })}
                      helperText="Titles you held here, oldest first, e.g. 'Associate SE (Jul 2021) → SE I (Feb 2022) → SE II (Aug 2023)'. Shown next to the location; put your current title in Job title."
                    />
                    <BulletFields
                      label="Projects / responsibilities"
                      values={job.bullets}
                      suggested={BULLETS_PER_JOB}
                      onChange={(bullets) => setJob({ bullets })}
                    />
                  </EntryCard>
                )
              })}
              <Box>
                <Button
                  variant="outlined"
                  onClick={() => set({ experience: [...draft.experience, emptyJob()] })}
                >
                  Add job
                </Button>
              </Box>
            </Stack>
          )}

          {step === 'projects' && (
            <Stack spacing={2}>
              <Hint>
                Optional. Side or open-source projects that show skills your jobs don't. Skip this
                if your experience already covers it.
              </Hint>
              {draft.projects.map((project, i) => {
                const setProject = (changes: Partial<typeof project>) =>
                  set({
                    projects: draft.projects.map((p, k) => (k === i ? { ...p, ...changes } : p)),
                  })
                return (
                  <EntryCard
                    key={i}
                    title={project.name || `Project ${i + 1}`}
                    index={i}
                    count={draft.projects.length}
                    onMove={(to) => set({ projects: move(draft.projects, i, to) })}
                    onRemove={() => set({ projects: draft.projects.filter((_p, k) => k !== i) })}
                  >
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                      <TextField
                        label="Project name"
                        required
                        value={project.name}
                        onChange={(e) => setProject({ name: e.target.value })}
                        fullWidth
                      />
                      <TextField
                        label="Link"
                        value={project.link}
                        onChange={(e) => setProject({ link: e.target.value })}
                        fullWidth
                      />
                    </Stack>
                    <BulletFields
                      label="What you built"
                      values={project.bullets}
                      suggested={BULLETS_PER_PROJECT}
                      onChange={(bullets) => setProject({ bullets })}
                    />
                  </EntryCard>
                )
              })}
              <Box>
                <Button
                  variant="outlined"
                  onClick={() => set({ projects: [...draft.projects, emptyProject()] })}
                >
                  Add project
                </Button>
              </Box>
            </Stack>
          )}

          {step === 'education' && (
            <Stack spacing={2}>
              <Hint>Degrees, diplomas, or bootcamps. Most recent first.</Hint>
              {draft.education.map((edu, i) => {
                const setEdu = (changes: Partial<typeof edu>) =>
                  set({
                    education: draft.education.map((e, k) => (k === i ? { ...e, ...changes } : e)),
                  })
                return (
                  <EntryCard
                    key={i}
                    title={edu.school || `Education ${i + 1}`}
                    index={i}
                    count={draft.education.length}
                    onMove={(to) => set({ education: move(draft.education, i, to) })}
                    onRemove={() => set({ education: draft.education.filter((_e, k) => k !== i) })}
                  >
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                      <TextField
                        label="School"
                        required
                        value={edu.school}
                        onChange={(e) => setEdu({ school: e.target.value })}
                        fullWidth
                      />
                      <TextField
                        label="Degree"
                        value={edu.degree}
                        onChange={(e) => setEdu({ degree: e.target.value })}
                        helperText="e.g. 'BSc, Computer Science'"
                        fullWidth
                      />
                    </Stack>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                      <TextField
                        label="Location"
                        value={edu.location}
                        onChange={(e) => setEdu({ location: e.target.value })}
                        fullWidth
                      />
                      <TextField
                        label="Start"
                        value={edu.start}
                        onChange={(e) => setEdu({ start: e.target.value })}
                        helperText={DATE_HELP}
                        fullWidth
                      />
                      <TextField
                        label="End"
                        value={edu.end}
                        onChange={(e) => setEdu({ end: e.target.value })}
                        fullWidth
                      />
                    </Stack>
                    <TextField
                      label="Details (optional)"
                      multiline
                      minRows={2}
                      value={edu.details}
                      onChange={(e) => setEdu({ details: e.target.value })}
                      helperText="One per line: honours, GPA, relevant courses."
                    />
                  </EntryCard>
                )
              })}
              <Box>
                <Button
                  variant="outlined"
                  onClick={() => set({ education: [...draft.education, emptyEducation()] })}
                >
                  Add education
                </Button>
              </Box>
            </Stack>
          )}

          {step === 'skills' && (
            <Stack spacing={2}>
              <Hint>
                Use the exact names job postings use (e.g. “PostgreSQL”, “React”), since ATS keyword
                matching is literal. Separate skills with commas. Empty groups are left out.
              </Hint>
              {draft.skills.map((group, i) => (
                <Stack key={i} direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                  <TextField
                    label="Group"
                    size="small"
                    value={group.category}
                    onChange={(e) =>
                      set({
                        skills: draft.skills.map((g, k) =>
                          k === i ? { ...g, category: e.target.value } : g,
                        ),
                      })
                    }
                    sx={{ minWidth: 200 }}
                  />
                  <TextField
                    label="Skills"
                    size="small"
                    value={group.items}
                    onChange={(e) =>
                      set({
                        skills: draft.skills.map((g, k) =>
                          k === i ? { ...g, items: e.target.value } : g,
                        ),
                      })
                    }
                    fullWidth
                  />
                  <Button
                    size="small"
                    color="inherit"
                    onClick={() => set({ skills: draft.skills.filter((_g, k) => k !== i) })}
                  >
                    Remove
                  </Button>
                </Stack>
              ))}
              <Box>
                <Button
                  size="small"
                  onClick={() => set({ skills: [...draft.skills, { category: '', items: '' }] })}
                >
                  Add group
                </Button>
              </Box>
              <TextField
                label="Certifications (optional)"
                multiline
                minRows={2}
                value={draft.certifications}
                onChange={(e) => set({ certifications: e.target.value })}
                helperText="One per line, e.g. 'AWS Certified Developer – Associate (2024)'."
              />
            </Stack>
          )}

          {step === 'review' && (
            <Stack spacing={2}>
              <TextField
                label="Additional context for tailoring (optional)"
                multiline
                minRows={3}
                value={draft.additionalContext}
                onChange={(e) => set({ additionalContext: e.target.value })}
                helperText="True facts that didn't fit on the page. Tailoring may use them; it never invents anything."
              />
              {previewState.isLoading && <CircularProgress aria-label="Rendering preview" />}
              {previewState.isError && (
                <ErrorMessage
                  message={errorDetail(previewState.error) ?? "Couldn't render the preview."}
                />
              )}
              {previewUrl && !previewState.isLoading && (
                <PdfPreview src={previewUrl} title="Resume preview" />
              )}
            </Stack>
          )}

          {problems.length > 0 && (
            <Alert severity="warning">
              {problems.map((p) => (
                <div key={p}>{p}</div>
              ))}
            </Alert>
          )}
          {saveError && <ErrorMessage message={errorDetail(saveError)} />}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} sx={{ mr: 'auto' }}>
          Cancel
        </Button>
        {/* Always shown (disabled on the first step) so the buttons don't shift between steps. */}
        <Button variant="outlined" disabled={stepIndex === 0} onClick={() => goTo(stepIndex - 1)}>
          Back
        </Button>
        {step === 'review' ? (
          <Button variant="contained" loading={saving} onClick={save}>
            {editing ? 'Save changes' : 'Save resume'}
          </Button>
        ) : (
          <Button variant="contained" loading={loadingCopy} onClick={() => goTo(stepIndex + 1)}>
            Next
          </Button>
        )}
      </DialogActions>
    </Dialog>
  )
}
