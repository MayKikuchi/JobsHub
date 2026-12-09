# JobsHub

Job-search app: save postings (Chrome extension), track applications, and generate
tailored resumes and cover letters per job. Multi-user accounts, runs locally.

## Prerequisites
- PostgreSQL 18 running locally (`brew services start postgresql@18`) with role `jobshub` and
  databases `jobshub_dev` and `jobshub_test`
- uv, Node
- tectonic (`brew install tectonic`), which compiles the LaTeX resume and cover letter to PDF. The first compile downloads LaTeX packages (~1 min).
- Claude, for resume import and tailoring. Either:
  - **Local Claude Code (no API key):** install Claude Code and log in once (`claude`). With no key set,
    the server runs `claude -p` using that login, e.g. your Claude subscription. Local use only.
  - **Claude API:** add `ANTHROPIC_API_KEY=...` to `server/.env` (billed per use).

  `AI_BACKEND` in `server/.env` picks one: `auto` (default: the API if a key is set, else Claude Code),
  `api`, or `claude_code`. Restart the server after changing it.

## First-time setup
```sh
cd server && cp .env.example .env   # then fill in the password
uv sync && uv run alembic upgrade head
cd ../client && npm install
```

## Run (two terminals)
```sh
cd server && uv run fastapi dev app/main.py --port 1989
cd client && npm run dev            # http://localhost:3000
```

## Using it to apply
0. Open http://localhost:3000 → **Create account** (username + password), or **Sign in**.
1. Profile menu (avatar, top right) → **Make Resume** to build one step by step in the ATS-friendly template, or
   **Resumes** → **Upload resume** (PDF/DOCX). Keep several (e.g. Backend, Full-stack); **Make default** picks
   the one tailoring uses unless you choose another on the job page. **Edit** fixes anything an upload got wrong.
   When uploading, choose **Read it with Claude** (editable) or **Keep my file as-is** (your exact file; Claude
   reads its text only when tailoring, and **Convert with Claude** makes it editable later).
2. Save jobs with the Chrome extension (or **Add job**).
3. On a job's page, click **Generate tailored resume & cover letter**. Review the PDFs and the
   keyword report, edit if needed, then download individual files or the whole folder (.zip).
4. Apply with the job's apply link, then set the status to **Applied**.

## Chrome extension
See `extension/README.md` to load it into Chrome and save jobs from Google Jobs, LinkedIn, Indeed, or any page.

## Checks
```sh
cd server && uv run pytest && uv run ruff check . && uv run ruff format --check .
cd client && npm run typecheck && npm run lint && npm run build
```

## Database migrations
After changing `server/app/models.py`:
```sh
cd server && uv run alembic revision --autogenerate -m "describe change" && uv run alembic upgrade head
```
