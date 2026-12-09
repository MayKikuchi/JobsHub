# JobsHub
Job-search app. Multi-user (username + password accounts), runs locally. Current scope: see SPEC.md (source of truth).

## Layout (side by side, never nested)
- `client/`: React + TypeScript + Vite + React Router + Redux Toolkit + Material UI (MUI). Tests: Vitest + React Testing Library. Port 3000.
- `extension/`: Chrome extension (Manifest V3, plain JS, no build). Popup reads the active tab via `extract.js` and POSTs to `/api/jobs`.
- `server/`: Python + FastAPI, managed with uv. Tests: pytest. Port 1989.

## Commands
- server (run from `server/`): `uv run fastapi dev app/main.py --port 1989` · `uv run pytest` · `uv run ruff check . && uv run ruff format .` · migrations: `uv run alembic revision --autogenerate -m "..."` then `uv run alembic upgrade head`
- Postgres: `jobshub_dev` (app), `jobshub_test` (pytest only; tests roll back). Config in `server/.env` (see `.env.example`).
- client (run from `client/`): `npm run dev` · `npm run typecheck` · `npm run lint` · `npm run build` (tests not set up yet)

## Rules
- Every behavior change gets unit tests in that side's own tests dir.
- Mock external APIs in tests; never hit the network.
- Secrets go in `.env` (gitignored). Never hardcode keys or allowed origins.
- Claude: `server/app/ai.py` only (model from settings, default `claude-opus-5-5`). Two backends behind `_parse`: the Claude API and the local Claude Code CLI (`AI_BACKEND`). Tests must mock `app.ai` functions or `subprocess.run`; never call the real API or CLI in tests (conftest's `no_real_claude` enforces this).
- Generated resumes/cover letters must never invent experience; keep the truthfulness rules in `ai.py`.
- Python: type hints everywhere. TS: strict mode.
- Client UI: use MUI components and follow Material Design guidelines. Colors come only from
  `client/src/theme.ts` (olive garden feast palette); never hardcode hex values in components.
- Every endpoint except `/api/health` and `/api/auth/*` takes `user: CurrentUser` and must filter by `user.id`; another user's row returns 404. Add an isolation test for new endpoints.
- Client: all server calls go through RTK Query endpoints in `client/src/api/api.ts`. Never call `fetch` from components.
- Don't build beyond the current SPEC.md milestone. Ask if unclear.
- Every change goes on a feature branch with a PR (use .github/pull_request_template.md). Never commit to main.
- The user is learning: explain non-obvious decisions briefly.
