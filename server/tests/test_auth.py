from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient

from tests.conftest import SIGNUP

PROTECTED = [
    ("GET", "/api/auth/me"),
    ("GET", "/api/profile"),
    ("GET", "/api/jobs"),
    ("POST", "/api/jobs"),
    ("POST", "/api/jobs/lookup"),
    ("GET", "/api/jobs/1"),
    ("GET", "/api/resumes"),
    ("POST", "/api/resumes/preview.pdf"),
    ("GET", "/api/jobs/1/documents"),
]


@pytest.mark.parametrize(("method", "path"), PROTECTED)
def test_endpoints_require_sign_in(anon_client: TestClient, method: str, path: str) -> None:
    assert anon_client.request(method, path).status_code == 401


def test_health_is_public(anon_client: TestClient) -> None:
    assert anon_client.get("/api/health").status_code == 200


def test_signup_signs_in_with_httponly_cookie(anon_client: TestClient) -> None:
    response = anon_client.post("/api/auth/signup", json={**SIGNUP, "username": "May_K"})
    assert response.status_code == 201
    assert response.json()["username"] == "may_k"  # stored lowercased
    cookie = response.headers["set-cookie"]
    assert "jobshub_session=" in cookie and "HttpOnly" in cookie and "SameSite=lax" in cookie
    assert anon_client.get("/api/auth/me").json()["username"] == "may_k"


def test_usernames_are_unique_case_insensitively(make_client: Callable, anon_client) -> None:
    make_client("alice")
    response = anon_client.post("/api/auth/signup", json={**SIGNUP, "username": "ALICE"})
    assert response.status_code == 409


@pytest.mark.parametrize(
    "overrides",
    [
        {"username": "ab"},
        {"username": "a" * 31},
        {"username": "bad name"},
        {"username": "bad-name"},
        {"password": "short"},
        {"city": "Nowhere"},
    ],
)
def test_signup_validation(anon_client: TestClient, overrides: dict) -> None:
    assert anon_client.post("/api/auth/signup", json={**SIGNUP, **overrides}).status_code == 422


def test_login_and_logout(make_client: Callable, anon_client: TestClient) -> None:
    make_client("bob")
    wrong = anon_client.post("/api/auth/login", json={"username": "bob", "password": "nope nope"})
    unknown = anon_client.post("/api/auth/login", json={"username": "nobody", "password": "x"})
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json()  # don't reveal which usernames exist

    ok = anon_client.post(
        "/api/auth/login", json={"username": "BOB", "password": SIGNUP["password"]}
    )
    assert ok.status_code == 200
    assert anon_client.get("/api/auth/me").json()["username"] == "bob"

    assert anon_client.post("/api/auth/logout").status_code == 204
    assert anon_client.get("/api/auth/me").status_code == 401


def test_bearer_token_works_for_extension(anon_client: TestClient) -> None:
    anon_client.post("/api/auth/signup", json={**SIGNUP, "username": "carol"})
    token = anon_client.cookies.get("jobshub_session")
    anon_client.cookies.clear()
    assert anon_client.get("/api/auth/me").status_code == 401
    headers = {"Authorization": f"Bearer {token}"}
    assert anon_client.get("/api/auth/me", headers=headers).json()["username"] == "carol"


def test_users_cannot_see_each_others_data(make_client: Callable) -> None:
    alice = make_client("alice")
    bob = make_client("bob2")
    job = {"url": "https://x.test/1", "title": "Engineer", "company": "Acme"}
    alice_job = alice.post("/api/jobs", json=job).json()["job"]

    assert bob.get("/api/jobs").json() == []
    assert bob.get(f"/api/jobs/{alice_job['id']}").status_code == 404
    assert bob.patch(f"/api/jobs/{alice_job['id']}", json={"notes": "x"}).status_code == 404
    assert bob.delete(f"/api/jobs/{alice_job['id']}").status_code == 404
    assert bob.get(f"/api/jobs/{alice_job['id']}/documents").status_code == 404

    # Same posting saved by both users = two separate jobs (dedupe is per user).
    bob_job = bob.post("/api/jobs", json=job).json()
    assert bob_job["created"] is True
    assert alice.get("/api/jobs").json()[0]["id"] == alice_job["id"]
