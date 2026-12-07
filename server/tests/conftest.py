"""Test setup: every test runs against jobshub_test inside a transaction that is rolled back,
so tests never touch dev data and never see each other's rows."""

from collections.abc import Iterator

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session

from app.config import SERVER_DIR, settings
from app.db import get_db
from app.main import app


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


@pytest.fixture
def client(db: Session) -> Iterator[TestClient]:
    app.dependency_overrides[get_db] = lambda: db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
