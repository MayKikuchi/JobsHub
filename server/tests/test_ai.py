import json
import subprocess
from typing import Any

import pytest

from app import ai
from app.config import settings
from tests.test_documents import RESUME


class FakeRun:
    """Stands in for subprocess.run; records the call and returns a canned CLI result."""

    def __init__(self, stdout: str, returncode: int = 0, stderr: str = "") -> None:
        self.result = subprocess.CompletedProcess([], returncode, stdout, stderr)
        self.calls: list[dict[str, Any]] = []

    def __call__(self, command: list[str], **kwargs: Any) -> subprocess.CompletedProcess:
        self.calls.append({"command": command, **kwargs})
        return self.result


def cli_success(output: dict) -> str:
    return json.dumps({"type": "result", "is_error": False, "structured_output": output})


@pytest.fixture
def claude_code(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "ai_backend", "claude_code")


def test_auto_prefers_api_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "ai_backend", "auto")
    monkeypatch.setattr(settings, "anthropic_api_key", "sk-test")
    assert ai.backend() == "api"


def test_auto_uses_installed_cli_without_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "ai_backend", "auto")
    monkeypatch.setattr(ai.shutil, "which", lambda _name: "/usr/local/bin/claude")
    assert ai.backend() == "claude_code"


def test_auto_without_key_or_cli_explains_both_options(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "ai_backend", "auto")
    with pytest.raises(ai.AIError, match="ANTHROPIC_API_KEY.*Claude Code"):
        ai.backend()


def test_claude_code_returns_validated_output(
    claude_code: None, monkeypatch: pytest.MonkeyPatch
) -> None:
    run = FakeRun(cli_success(RESUME.model_dump()))
    monkeypatch.setattr(ai.subprocess, "run", run)
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-should-not-be-passed")

    assert ai.parse_resume("Jane Doe resume text") == RESUME

    call = run.calls[0]
    assert "Jane Doe resume text" in call["input"]  # prompt goes over stdin
    command = call["command"]
    assert command[command.index("--tools") + 1] == ""  # no tools
    assert "--json-schema" in command
    assert "ANTHROPIC_API_KEY" not in call["env"]  # uses the CLI's own login, never an API key


def test_claude_code_not_logged_in(claude_code: None, monkeypatch: pytest.MonkeyPatch) -> None:
    stdout = json.dumps({"is_error": True, "result": "Not logged in · Please run /login"})
    monkeypatch.setattr(ai.subprocess, "run", FakeRun(stdout, returncode=1))
    with pytest.raises(ai.AIError, match="isn't logged in"):
        ai.parse_resume("x")


def test_claude_code_missing_cli(claude_code: None) -> None:
    with pytest.raises(ai.AIError, match="isn't installed"):
        ai.parse_resume("x")


def test_claude_code_bad_output(claude_code: None, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(ai.subprocess, "run", FakeRun(cli_success({"name": "only a name"})))
    with pytest.raises(ai.AIError, match="incomplete"):
        ai.parse_resume("x")
