# JobsHub: Milestone 1 (Basic App)

## Goal
A local, single-user app where I can create a profile (city, target job title,
years of experience) and land on a main page. Job listings come in Milestone 2.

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
- **City**: dropdown of ~20 major world cities, hardcoded in the client, stored as a plain string (e.g. "Tokyo, Japan").
- **Target job title**: free-text input, required, 2–100 chars.
- **Years of experience**: integer 0–50, required.
- Client-side validation with inline errors; the server validates too.
- If a profile already exists, submitting REPLACES it.

### Main page
- Fetches `GET /api/profile` on load.
- If no profile exists (e.g. navigating to `/home` directly), redirect to `/`.

### Shared components
- `Button`: presentational only (children, onClick, disabled, type).
- `ErrorMessage`: optional `message` prop, defaults to generic text
  ("Something went wrong. Please try again."); renders with `role="alert"`.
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
TBD. To be explored together. Plan: SQLAlchemy ORM + Alembic migrations so the
DB engine can be swapped (e.g. SQLite → Postgres) cheaply.

## Out of scope (Milestone 1)
Real auth, multiple users/usernames, job fetching, deployment, visual polish.

## Acceptance criteria
- [ ] Create account → profile saved in DB → lands on `/home` showing it
- [ ] Restart server → "Sign in" still finds the profile (persistence)
- [ ] Sign in with no profile → generic error under the Sign in button
- [ ] Unknown URL → 404 page
- [ ] Invalid form input → inline errors, nothing saved
- [ ] `pytest`, `ruff`, `vitest`, `eslint` all pass

## Future notes
- Prod: FastAPI serves `client/dist` with SPA fallback; unknown `/api/*` → JSON 404 (not index.html).
- Job titles: when fetching jobs, show postings without YOE if the title matches the target
  role family (e.g. "Software Engineer II", "Senior Software Developer").
- Multi-user (usernames) deferred.
