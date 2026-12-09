# JobsHub: Milestone 1 (Basic App)

## Goal
A local, multi-user app: each user has an account (username + password), a profile (city, target
job title, years of experience), saved jobs, one or more resumes (one is the default), and tailored documents.

## Status
- Profile is fully connected: client → Vite proxy → FastAPI → PostgreSQL 18 (`jobshub_dev`).
- Server: SQLAlchemy 2 + Alembic migrations; pytest runs against `jobshub_test` (each test rolled back).
- Jobs inbox: `job` table; `GET/POST /api/jobs`, `GET/PATCH/DELETE /api/jobs/{id}`. Saving the same posting
  twice returns the existing job (dedupe by source external id, else title|company|location).
  `POST /api/jobs/lookup` (same body and matching as save, never creates) returns `{job | null}`; the
  extension uses it to show a disabled "✓ In JobsHub" button and an Open link for already-saved jobs.
  Statuses: saved → applied (records `applied_at` once) → interviewing → offer / rejected; archived is hidden
  from the default list. Client: `/home` inbox with status tabs + manual "Add job"; `/jobs/:id` detail
  (status, apply links, notes, description, delete).
- Documents: master resume (upload PDF/DOCX → Claude `claude-opus-5-5` structured output → JSONB, editable,
  plus "additional context"). Per job: Claude tailors the resume + writes a cover letter (truthful only;
  mirrors JD keywords; matched/missing keyword report). Rendered to LaTeX (ATS-friendly: single column,
  standard headings, real text) → PDF via tectonic, plus DOCX and job_description.md. All files are
  stored in Postgres (`document_file`), previewed in the job page, downloadable individually
  (Name_Resume.pdf) or as a zip folder. Edits re-render the files.
- Profile menu: avatar (default resume's initials) at the top right → Profile & settings
  (`/settings?tab=profile`, edit city/title/YOE), Resumes (`/settings?tab=resume`; `/resume` redirects),
  Make Resume (`/settings?tab=resume&make=1`), Sign out (clears the RTK Query cache).
- **Multiple resumes:** `master_resume` has `name` and `is_default` (partial unique index: one default per
  user; a user's first resume becomes default; deleting the default promotes the most recently updated).
  API: `GET/POST /api/resumes`, `POST /api/resumes/upload` (multipart `file`, optional `name`; Claude
  parses it), `POST /api/resumes/preview.pdf` (render unsaved ResumeData), `GET/PATCH/DELETE
  /api/resumes/{id}`, `POST /api/resumes/{id}/default`, `GET /api/resumes/{id}/preview.pdf`.
  Uploads choose `parse` (multipart field, default true). `parse=false` keeps the file as-is: no
  Claude call, `parsed=false`, `data` null; tailoring then sends the extracted text
  (`<master_resume_text>`). `POST /api/resumes/{id}/convert` parses it later. Every upload stores the
  original bytes (`source_file`); `GET /api/resumes/{id}/original[?download=true]` returns them. An as-is
  PDF previews as the original; an as-is DOCX has no preview (409).
  `POST /api/jobs/{id}/documents` takes optional `{"resume_id"}` (default resume otherwise).
  Client: Resumes tab lists cards (preview, edit, make default, delete). **Make Resume** is a stepper
  dialog in the ATS template's section order (Start → Contact → Summary → Experience → Projects →
  Education → Skills → Review with PDF preview). Jobs have an optional `progression` (promotions, e.g. 'Associate SE (Jul 2021) → SE I (Feb 2022)'),
  rendered after the location on the job's subtitle line. Template-driven defaults: 3 bullet fields per job,
  2 per project (add/remove allowed). Start blank (contact copied from the default) or copy an existing
  resume. Editing a resume reuses the same dialog. Job page has a "Tailor from" picker (default
  preselected) when there is more than one resume.
- **Multi-user:** `app_user` (username unique, stored lowercase, 3–30 `[a-z0-9_]`; password ≥ 8, scrypt-hashed) +
  `user_session` (SHA-256 of an opaque token, 30-day expiry). Session token in an httpOnly SameSite=Lax cookie
  (`jobshub_session`; `COOKIE_SECURE=true` when hosted over HTTPS) or `Authorization: Bearer` (extension).
  `/api/auth/signup` (creates user + profile, signs in), `/login`, `/logout`, `/me`. Every other endpoint
  except `/api/health` requires sign-in and only sees the user's own rows; other users' jobs return 404.
  Job dedupe is per user. Client: `/sign-in`, `/create-account` (username + password + profile), signed-in
  pages redirect to `/sign-in` on 401; sign-out clears the RTK Query cache. Extension saves to whoever is
  signed in to the app (reads the session cookie), or shows "Sign in to JobsHub first".
- **Claude backends** (`AI_BACKEND`): `api` (Claude API, `ANTHROPIC_API_KEY`) or `claude_code` (local
  `claude -p --json-schema`, no tools, no MCP, empty working directory, uses the CLI's own login with
  `ANTHROPIC_API_KEY` removed from its environment). `auto` (default) = API if a key is set, else the CLI
  if installed. Same prompts and Pydantic output schemas for both.
- Deferred: client tests (Vitest + React Testing Library).

## Tooling
- UI: Material UI (MUI) components following Material Design guidelines, themed in
  `client/src/theme.ts` with the "olive garden feast" palette (606C38, 283618, FEFAE0, DDA15E, BC6C25).
  Colors come from the theme only; no hex values in components. Text must meet WCAG AA contrast.
- Client state/data: Redux Toolkit. Server data goes through RTK Query (`client/src/api/api.ts`);
  `createSlice` only for client-only state (none yet).
- Client lint: ESLint (typescript-eslint). TypeScript pinned to **6.0.3** because
  typescript-eslint does not support TypeScript 7 yet. Revisit when it does.

## Ports
- client: 3000 (Vite dev server)
- server: 1989 (FastAPI)
- In dev, Vite proxies `/api/*` → `http://localhost:1989`, so the browser sees one origin (no CORS).

## Pages (client, React Router)
| Route             | Page           | Behavior |
|-------------------|----------------|----------|
| `/`               | Landing        | "Sign in" and "Create account" buttons |
| `/create-account` | Create Account | Form → on success, navigate to `/home` |
| `/home`           | Main           | Shows the profile + empty state "Job listings coming soon" |
| `*`               | 404 Not Found  | "Page not found" + link back to `/` |

### Sign in
- Calls `GET /api/profile`.
- 200 → navigate to `/home`.
- 404 or network error → show `<ErrorMessage />` below the Sign in button (generic default text).
- KNOWN GAP: should eventually say "No profile found. Create an account."

### Create Account form
- **City**: dropdown, hardcoded in the client (`client/src/cities.ts`), stored as a plain string.
  For now the only option is "Vancouver, Canada".
- **Target job title**: free-text input, required, 2–100 chars.
- **Years of experience**: integer 0–50, required.
- Client-side validation with inline errors; the server validates too.
- If a profile already exists, submitting REPLACES it.

### Main page
- Fetches `GET /api/profile` on load.
- If no profile exists (e.g. navigating to `/home` directly), redirect to `/`.

### Shared components
- Buttons: MUI `Button` directly (no wrapper). Loading states use its `loading` prop.
- `ErrorMessage`: page/action-level errors, rendered as an MUI `Alert` (`role="alert"`); optional `message`
  prop defaulting to "There was an error" (`client/src/messages.ts`).
- Form field errors: MUI `TextField` `error` + `helperText` (same default text).
- `PageContainer`: shared page layout (MUI `Container`).
- For now, every error (API and form validation) uses the default text.
- The parent component owns error state and decides the message. The client maps
  HTTP status codes to friendly text; it never displays raw server error text.

## API (server, FastAPI)
| Method | Path           | Success | Errors |
|--------|----------------|---------|--------|
| GET    | `/api/health`  | 200 `{"status": "ok"}` | — |
| GET    | `/api/profile` | 200 profile | 404 if none |
| PUT    | `/api/profile` | 200 profile (create or replace) | 422 validation |

## Data model
`profile`: id, city, job_title, years_experience, created_at, updated_at

## Database
PostgreSQL 18 (Homebrew), app role `jobshub` (non-superuser). Databases: `jobshub_dev` (app),
`jobshub_test` (pytest). Config via `server/.env` (`DATABASE_URL`, `TEST_DATABASE_URL`).
Timestamps are `timestamptz`, sessions use UTC.

## Out of scope (Milestone 1)
Password reset, login rate limiting, job fetching from feeds, deployment, custom design beyond the MUI theme.

## Acceptance criteria
- [ ] Create account → profile saved in DB → lands on `/home` showing it
- [ ] Restart server → "Sign in" still finds the profile (persistence)
- [ ] Sign in with no profile → generic error under the Sign in button
- [ ] Unknown URL → 404 page
- [ ] Invalid form input → inline errors, nothing saved
- [ ] `pytest`, `ruff`, `eslint`, `tsc` all pass (`vitest` once client tests are added)

## Future notes
- Prod: FastAPI serves `client/dist` with SPA fallback; unknown `/api/*` → JSON 404 (not index.html).
- Job titles: when fetching jobs, show postings without YOE if the title matches the target
  role family (e.g. "Software Engineer II", "Senior Software Developer").
- Bundle size: the production JS bundle is ~580 kB (MUI); consider code-splitting routes if it grows.

## To do
- **Live updates:** when a job is saved (e.g. from the Chrome extension), open JobsHub tabs update
  without a refresh. Transport not decided yet:
  - **WebSocket:** two-way. Setup effort is medium: proxy `ws: true`, hand-written
    reconnect/backoff, and auth checked during the handshake.
  - **Server-Sent Events:** one-way, server → browser. Setup effort is low: plain HTTP,
    `EventSource` reconnects on its own, and the cookie auth already works.

  The client would invalidate the RTK Query `Job` LIST tag when an event arrives. Events must be
  scoped to the user.
