# JobsHub

**A self-hosted job-search workspace.** Save postings from any job site in one click, track every application, and generate an ATS-friendly resume and cover letter tailored to each job, without inventing experience.

![Python 3.13](https://img.shields.io/badge/python-3.13-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React 19](https://img.shields.io/badge/react-19-61DAFB?logo=react&logoColor=black)
![PostgreSQL 18](https://img.shields.io/badge/postgresql-18-4169E1?logo=postgresql&logoColor=white)
![Chrome MV3](https://img.shields.io/badge/chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white)

[Features](#features) · [Quick start](#quick-start) · [Configuration](#configuration) · [Development](#development) · [Roadmap](#roadmap)

---

## Features

- **One-click saving.** The Chrome extension adds a **Save to JobsHub** button to Google Jobs, LinkedIn, and Indeed, and its popup works on any other careers page. Saving a posting twice finds the existing job instead of creating a duplicate.
- **Application tracker.** Move jobs through *saved → applied → interviewing → offer / rejected / archived*, with apply links, notes, the full description, and the date you applied.
- **Multiple resumes.** Build one step by step in the **Make Resume** wizard, or upload a PDF/DOCX and either convert it to editable data or keep it as-is. Choose a default, and drag bullets to reorder them.
- **Tailored documents, kept truthful.** Claude rewrites your resume and drafts a cover letter for each posting. It mirrors the posting's keywords only where your experience supports them, and it lists the ones that matched and the ones that are missing. It never adds employers, titles, dates, or metrics.
- **ATS-friendly output.** Single-column LaTeX PDFs, plus DOCX copies. Download each file, or the whole application as a zip.
- **Multi-user.** Username and password accounts, and every record is scoped to its owner.
- **Bring your own Claude.** Use an Anthropic API key, or your local Claude Code login with no key at all.

## Quick start

### Prerequisites

| Tool | Notes |
| --- | --- |
| [PostgreSQL 18](https://www.postgresql.org/download/) | Local install, e.g. `brew install postgresql@18` |
| [uv](https://docs.astral.sh/uv/) | Python 3.13 package and project manager |
| [Node.js](https://nodejs.org/) 20+ | For the web client |
| [tectonic](https://tectonic-typesetting.github.io/) | Compiles the LaTeX documents. Its first run downloads packages (~1 min). |
| Claude | **Either** [Claude Code](https://claude.com/claude-code), installed and signed in, **or** an [Anthropic API key](https://console.anthropic.com/) |

### 1. Create the databases

```sh
createuser jobshub --pwprompt
createdb -O jobshub jobshub_dev
createdb -O jobshub jobshub_test   # used only by the test suite
```

### 2. Start the API server

```sh
cd server
cp .env.example .env               # set the database password (see Configuration)
uv sync
uv run alembic upgrade head
uv run fastapi dev app/main.py --port 1989
```

### 3. Start the web client

```sh
cd client
npm install
npm run dev                        # http://localhost:3000
```

### 4. Load the Chrome extension

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and choose the `extension/` folder.

See [extension/README.md](extension/README.md) for usage details.

### 5. Use it

1. Create an account at http://localhost:3000.
2. Build a resume with **Make Resume**, or upload an existing one.
3. Save a few jobs with the extension.
4. Open a job and click **Generate tailored resume & cover letter**.
5. Review the keyword report, edit the result if needed, and download it.

## Configuration

The server reads `server/.env`. Copy it from [`server/.env.example`](server/.env.example); it is gitignored.

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | SQLAlchemy URL for the app database (`jobshub_dev`) |
| `TEST_DATABASE_URL` | For tests | SQLAlchemy URL for the test database (`jobshub_test`) |
| `ANTHROPIC_API_KEY` | No | Uses the Claude API for parsing and tailoring |
| `AI_BACKEND` | No | `auto` (default) uses the API when a key is set and local Claude Code otherwise. Can also be set to `api` or `claude_code`. |

## Development

| | Location | Stack | Port |
| --- | --- | --- | --- |
| Web client | [`client/`](client/) | React 19, TypeScript, Vite, Redux Toolkit (RTK Query), Material UI | 3000 |
| API server | [`server/`](server/) | FastAPI, SQLAlchemy 2, Alembic, PostgreSQL, Jinja2 + LaTeX | 1989 |
| Extension | [`extension/`](extension/) | Chrome Manifest V3, plain JavaScript, no build step | n/a |

In development, Vite proxies `/api` to the server.

### Tests and checks

```sh
# Server
cd server
uv run pytest
uv run ruff check . && uv run ruff format --check .

# Client
cd client
npm run typecheck && npm run lint && npm run build
```

The server tests run against `jobshub_test`. Each test runs in a transaction that is rolled back afterward. Claude is always mocked, and a fixture fails any test that tries to reach the real API or CLI.

### Database migrations

```sh
cd server
uv run alembic revision --autogenerate -m "describe the change"
uv run alembic upgrade head
```

## Roadmap

- [ ] Live job-list updates when the extension saves a job (WebSocket or Server-Sent Events)
- [ ] Password reset and login rate limiting
- [ ] Production deployment
- [ ] Client test suite (Vitest + React Testing Library)

[`SPEC.md`](SPEC.md) holds the full specification and to-do list.

## Contributing

Issues and pull requests are welcome.

1. Create a branch from `main`, one change per branch.
2. Add tests for any behavior change.
3. Run the checks above.
4. Open a PR using the [template](.github/pull_request_template.md): **What**, **Why**, **Testing Steps**.

Project conventions (and the rules followed by AI coding agents) are in [`CLAUDE.md`](CLAUDE.md).
