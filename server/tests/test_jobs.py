from collections.abc import Callable

from fastapi.testclient import TestClient

JOB = {
    "source": "google_jobs",
    "external_id": "abc123",
    "url": "https://www.google.com/search?q=software+engineer&udm=8",
    "title": "Software Engineer II",
    "company": "Acme",
    "location": "Vancouver, BC",
    "description": "Build things. 3+ years of Python.",
    "apply_links": [{"label": "Apply on LinkedIn", "url": "https://linkedin.com/jobs/view/1"}],
}


def save(client: TestClient, **overrides: object) -> dict:
    response = client.post("/api/jobs", json={**JOB, **overrides})
    assert response.status_code in (200, 201), response.text
    return response.json()


def test_save_job_creates_it_with_saved_status(client: TestClient) -> None:
    response = client.post("/api/jobs", json=JOB)
    assert response.status_code == 201
    body = response.json()
    assert body["created"] is True
    assert body["job"]["status"] == "saved"
    assert body["job"]["apply_links"][0]["label"] == "Apply on LinkedIn"


def test_saving_same_posting_twice_returns_existing(client: TestClient) -> None:
    first = save(client)
    response = client.post("/api/jobs", json={**JOB, "title": "Changed title"})
    assert response.status_code == 200
    assert response.json() == {"job": first["job"], "created": False}


def test_dedupe_without_external_id_uses_title_company_location(client: TestClient) -> None:
    no_id = {k: v for k, v in JOB.items() if k != "external_id"}
    first = client.post("/api/jobs", json=no_id).json()
    again = client.post(
        "/api/jobs", json={**no_id, "title": "  software engineer ii ", "company": "ACME"}
    ).json()
    assert again["created"] is False
    assert again["job"]["id"] == first["job"]["id"]


def test_list_jobs_newest_first_and_hides_archived(client: TestClient) -> None:
    a = save(client, external_id="a", title="A")["job"]
    b = save(client, external_id="b", title="B")["job"]
    c = save(client, external_id="c", title="C")["job"]
    client.patch(f"/api/jobs/{b['id']}", json={"status": "archived"})

    ids = [j["id"] for j in client.get("/api/jobs").json()]
    assert ids == [c["id"], a["id"]]

    archived = client.get("/api/jobs", params={"status": "archived"}).json()
    assert [j["id"] for j in archived] == [b["id"]]


def test_marking_applied_records_applied_at_once(client: TestClient) -> None:
    job = save(client)["job"]
    applied = client.patch(f"/api/jobs/{job['id']}", json={"status": "applied"}).json()
    assert applied["applied_at"] is not None

    later = client.patch(f"/api/jobs/{job['id']}", json={"status": "interviewing"}).json()
    assert later["applied_at"] == applied["applied_at"]


def test_patch_updates_only_sent_fields(client: TestClient) -> None:
    job = save(client)["job"]
    updated = client.patch(f"/api/jobs/{job['id']}", json={"notes": "Referral from Sam"}).json()
    assert updated["notes"] == "Referral from Sam"
    assert updated["status"] == "saved"
    assert updated["title"] == JOB["title"]


def test_patch_rejects_unknown_status(client: TestClient) -> None:
    job = save(client)["job"]
    assert client.patch(f"/api/jobs/{job['id']}", json={"status": "ghosted"}).status_code == 422


def test_get_and_delete_job(client: TestClient) -> None:
    job = save(client)["job"]
    assert client.get(f"/api/jobs/{job['id']}").json()["id"] == job["id"]
    assert client.delete(f"/api/jobs/{job['id']}").status_code == 204
    assert client.get(f"/api/jobs/{job['id']}").status_code == 404


def test_save_requires_title_company_url(client: TestClient) -> None:
    for missing in ("title", "company", "url"):
        payload = {k: v for k, v in JOB.items() if k != missing}
        assert client.post("/api/jobs", json=payload).status_code == 422, missing


def test_lookup_finds_saved_posting_without_creating(
    client: TestClient, make_client: Callable[[str], TestClient]
) -> None:
    assert client.post("/api/jobs/lookup", json=JOB).json() == {"job": None}
    assert client.get("/api/jobs").json() == []  # lookup never creates

    saved = save(client)["job"]
    # The page may read slightly different text; the site's job id still matches.
    found = client.post("/api/jobs/lookup", json={**JOB, "description": "changed"}).json()
    assert found["job"]["id"] == saved["id"]

    other = make_client("other")
    assert other.post("/api/jobs/lookup", json=JOB).json() == {"job": None}  # per user
