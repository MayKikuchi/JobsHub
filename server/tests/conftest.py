"""Test setup: every test runs against jobshub_test inside a transaction that is rolled back,
so tests never touch dev data and never see each other's rows."""

from collections.abc import Callable, Iterator

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session

from app.config import SERVER_DIR, settings
from app.db import get_db
from app.main import app


@pytest.fixture(autouse=True)
def no_real_claude(monkeypatch: pytest.MonkeyPatch) -> None:
    """Tests never call a real Claude: no API key, the API backend, and no CLI on PATH."""
    monkeypatch.setattr(settings, "anthropic_api_key", None)
    monkeypatch.setattr(settings, "ai_backend", "api")
    monkeypatch.setattr(settings, "claude_cli_path", "jobshub-test-no-claude-cli")


@pytest.fixture(scope="session")
def engine() -> Iterator[Engine]:
    if not settings.test_database_url:
        pytest.fail("TEST_DATABASE_URL is not set (see server/.env.example)")
    if settings.test_database_url == settings.database_url:
        pytest.fail("TEST_DATABASE_URL must differ from DATABASE_URL; tests would wipe dev data")

    # Build the schema with the real migrations, so migrations are tested too.
    cfg = Config(str(SERVER_DIR / "alembic.ini"))
    cfg.set_main_option("script_location", str(SERVER_DIR / "migrations"))
    cfg.set_main_option("sqlalchemy.url", settings.test_database_url)
    command.downgrade(cfg, "base")
    command.upgrade(cfg, "head")

    engine = create_engine(settings.test_database_url, connect_args={"options": "-c timezone=utc"})
    yield engine
    engine.dispose()


@pytest.fixture
def db(engine: Engine) -> Iterator[Session]:
    with engine.connect() as connection:
        transaction = connection.begin()
        # Commits inside app code become savepoints; the outer transaction is rolled back.
        session = Session(bind=connection, join_transaction_mode="create_savepoint")
        try:
            yield session
        finally:
            session.close()
            transaction.rollback()


SIGNUP = {
    "username": "tester",
    "password": "correct horse",
    "city": "Vancouver, Canada",
    "job_title": "Software Engineer",
    "years_experience": 5,
}


@pytest.fixture
def anon_client(db: Session) -> Iterator[TestClient]:
    """Not signed in."""
    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def make_client(db: Session) -> Iterator[Callable[[str], TestClient]]:
    """Factory: a new client signed up (and signed in) as the given username."""
    app.dependency_overrides[get_db] = lambda: db
    clients: list[TestClient] = []

    def make(username: str) -> TestClient:
        test_client = TestClient(app)
        response = test_client.post("/api/auth/signup", json={**SIGNUP, "username": username})
        assert response.status_code == 201, response.text
        clients.append(test_client)
        return test_client

    yield make
    for c in clients:
        c.close()
    app.dependency_overrides.clear()


@pytest.fixture
def client(make_client: Callable[[str], TestClient]) -> TestClient:
    """Signed in as 'tester' (whose profile was created at signup)."""
    return make_client("tester")
