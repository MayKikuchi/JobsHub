# JobsHub

A job-search workspace: save postings from any job site with a Chrome extension, track every application in one place, and generate an ATS-friendly resume and cover letter tailored to each job, with Claude, without inventing experience.

**Stack:** React 19 · TypeScript · Redux Toolkit (RTK Query) · Material UI · Python 3.13 · FastAPI · SQLAlchemy 2 · Alembic · PostgreSQL 18 · LaTeX (tectonic) · Claude (API or local Claude Code) · Chrome extension (Manifest V3)

## Features

- **Save jobs from anywhere.** A Chrome extension adds a "Save to JobsHub" button to Google Jobs, LinkedIn, and Indeed, and works on any other page through its popup. It reads JSON-LD `JobPosting` data first, then falls back to site-specific readers and the page text. Saving the same posting twice finds the existing job.
- **Application tracker.** An inbox with statuses: saved → applied → interviewing → offer / rejected / archived. Each job keeps its apply links, notes, description, and the date you applied.
- **Resumes, several per user.** Build one step by step in the **Make Resume** wizard, or upload a PDF/DOCX. An upload can be converted by Claude into editable data or kept as-is. Pick a default, and drag bullets to reorder them.
- **Tailored documents per job.** Claude rewrites your resume and writes a cover letter for the posting:
  - It mirrors the posting's exact keywords where your experience supports them.
  - It reports which keywords matched and which are missing.
  - It never adds skills, numbers, or titles that aren't in your source material.

  Output is a single-column LaTeX resume and cover letter compiled to PDF, plus DOCX and the job description. Everything is stored in Postgres and downloadable per file or as a zip.
- **Accounts.** Username and password (scrypt), httpOnly session cookies, and every row scoped to its owner. Another user's data returns 404.

## How it works

```mermaid
flowchart LR
  ext[Chrome extension] -- "Bearer session token" --> api
  ui[React + RTK Query<br/>Vite :3000] -- "/api (dev proxy)" --> api[FastAPI :1989]
  api --> db[(PostgreSQL<br/>jobs, resumes, files)]
  api -- "structured output<br/>(Pydantic schema)" --> claude[Claude API or<br/>local Claude Code CLI]
  api -- "Jinja2 → LaTeX" --> tex[tectonic → PDF]
```

Design decisions worth knowing:

- **Structured outputs end to end.** Resume parsing and tailoring return Pydantic models (`server/app/resume_schema.py`). The same schema is used for Claude's output, JSONB storage, the API, and rendering, so there's no hand-written JSON handling.
- **Truthfulness is part of the design, not a hope.**
  - The tailoring prompt forbids new employers, titles, dates, or metrics.
  - Unsupported job keywords go into a visible "missing" list instead of the resume.
  - Hand edits re-render the files.
- **ATS-friendly output.**
  - One column, standard headings, and no tables, images, or headers/footers.
  - Contact details sit in the body.
  - Tests extract text from the generated PDF to check that it reads in order.
- **Two Claude backends behind one function** (`server/app/ai.py`):
  - the Claude API, or the local `claude -p --json-schema` CLI
  - the CLI path runs with no tools, no MCP servers, an empty working directory, and the API key removed from its environment, so it uses the local login
  - `AI_BACKEND=auto` picks the API when a key is set
- **Extension auth without CORS gymnastics.** The extension's background worker reads the app's own session cookie (`chrome.cookies`) and sends it as a Bearer token. The server accepts either the cookie or the header.
- **One API layer on the client.** Every server call is an RTK Query endpoint in `client/src/api/api.ts`. Cache tags keep lists and details in sync after mutations, and signing out resets the cache so the next user never sees stale data.

## Run it locally

**Prerequisites:**
- PostgreSQL 18
- [uv](https://docs.astral.sh/uv/)
- Node 20+
- [tectonic](https://tectonic-typesetting.github.io/) (`brew install tectonic`). Its first compile downloads LaTeX packages (about 1 minute).
- Claude, from either:
  - **Claude Code**, installed and logged in (`claude`). No API key needed, local use only.
  - **An Anthropic API key**, in `server/.env`.

```sh
# Database (once)
createuser jobshub --pwprompt
createdb -O jobshub jobshub_dev
createdb -O jobshub jobshub_test

# Server
cd server
cp .env.example .env          # set the database password; optionally ANTHROPIC_API_KEY / AI_BACKEND
uv sync && uv run alembic upgrade head
uv run fastapi dev app/main.py --port 1989

# Client (second terminal)
cd client && npm install && npm run dev   # http://localhost:3000
```

**Chrome extension:** open `chrome://extensions`, turn on Developer mode, click **Load unpacked**, and choose `extension/`. See [extension/README.md](extension/README.md).

**Using it:**
1. Create an account.
2. Go to **Make Resume** or upload a resume.
3. Save jobs with the extension.
4. On a job, click **Generate tailored resume & cover letter**.
5. Review the keyword report, edit if needed, then download.

## Tests and checks

```sh
cd server && uv run pytest && uv run ruff check . && uv run ruff format --check .
cd client && npm run typecheck && npm run lint && npm run build
```

Server tests run against a separate `jobshub_test` database. The schema is built from the Alembic migrations, and each test runs in a transaction that's rolled back. Tests cover:
- per-user isolation on every endpoint
- document rendering, by extracting the PDF text
- both Claude backends, with the API and CLI mocked

A fixture makes it impossible for a test to call the real API or CLI.

## How this was built

JobsHub was built with AI assistance (Claude Code) as practice in AI-assisted development:
- **Spec first:** [`SPEC.md`](SPEC.md) is the source of truth.
- **Repository rules for the agent:** [`CLAUDE.md`](CLAUDE.md).
- **One feature branch and pull request per change,** each with What / Why / Testing Steps.
- **Every behavior change ships with tests.**

## Not yet

These are deliberately out of scope while it runs locally:
- password reset and login rate limiting
- deployment (an SPA fallback in FastAPI, and Workload Identity Federation instead of a stored API key)
- client tests (Vitest + React Testing Library)
