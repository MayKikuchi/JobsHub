from fastapi.testclient import TestClient

VALID = {"city": "Vancouver, Canada", "job_title": "Software Engineer", "years_experience": 5}


def test_signup_creates_profile(client: TestClient) -> None:
    body = client.get("/api/profile").json()
    assert body["job_title"] == "Software Engineer"
    assert body["years_experience"] == 5


def test_put_replaces_profile(client: TestClient) -> None:
    first = client.get("/api/profile").json()
    second = client.put(
        "/api/profile", json={**VALID, "job_title": "Senior Engineer", "years_experience": 7}
    ).json()

    assert second["id"] == first["id"]  # same row, replaced
    assert second["job_title"] == "Senior Engineer"
    assert client.get("/api/profile").json()["years_experience"] == 7


def test_put_trims_job_title(client: TestClient) -> None:
    body = client.put("/api/profile", json={**VALID, "job_title": "  Engineer  "}).json()
    assert body["job_title"] == "Engineer"


def test_put_rejects_invalid_input(client: TestClient) -> None:
    for bad in (
        {**VALID, "city": "Paris, France"},
        {**VALID, "job_title": "x"},
        {**VALID, "job_title": "   "},
        {**VALID, "years_experience": -1},
        {**VALID, "years_experience": 51},
        {**VALID, "years_experience": 2.5},
    ):
        response = client.put("/api/profile", json=bad)
        assert response.status_code == 422, bad
    assert client.get("/api/profile").json()["job_title"] == "Software Engineer"  # unchanged
