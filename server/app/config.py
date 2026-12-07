from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

SERVER_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """App configuration, read from environment variables or server/.env."""

    model_config = SettingsConfigDict(env_file=SERVER_DIR / ".env", extra="ignore")

    database_url: str
    test_database_url: str | None = None
    # Claude API (resume parsing + tailoring). Get a key at https://console.anthropic.com
    anthropic_api_key: str | None = None
    claude_model: str = "claude-opus-5-5"
    # Send the session cookie only over HTTPS (enable when hosted).
    cookie_secure: bool = False


settings = Settings()  # type: ignore[call-arg]  # values come from the environment
