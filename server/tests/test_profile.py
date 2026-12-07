from fastapi.testclient import TestClient

VALID = {"city": "Vancouver, Canada", "job_title": "Software Engineer", "years_experience": 5}


def test_get_profile_returns_404_when_none_exists(client: TestClient) -> None:
    response = client.get("/api/profile")
    assert response.status_code == 404


def test_put_creates_profile_then_get_returns_it(client: TestClient) -> None:
    created = client.put("/api/profile", json=VALID)
    assert created.status_code == 200
    body = created.json()
    assert body["job_title"] == "Software Engineer"
    assert body["id"] > 0

    fetched = client.get("/api/profile")
    assert fetched.status_code == 200
    assert fetched.json() == body


def test_put_replaces_existing_profile(client: TestClient) -> None:
    first = client.put("/api/profile", json=VALID).json()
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
    assert client.get("/api/profile").status_code == 404  # nothing saved
