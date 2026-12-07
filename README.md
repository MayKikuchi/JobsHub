# JobsHub

Personal job-search app: save postings (Chrome extension), track applications, and generate
tailored resumes and cover letters per job. Single user, runs locally.

## Prerequisites
- PostgreSQL 18 running locally (`brew services start postgresql@18`) with role `jobshub` and
  databases `jobshub_dev` and `jobshub_test`
- uv, Node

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
