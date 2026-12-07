from fastapi import FastAPI

from app.routers import jobs, profile

app = FastAPI(title="JobsHub API")
app.include_router(profile.router)
app.include_router(jobs.router)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
