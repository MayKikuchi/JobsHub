from fastapi import FastAPI

from app.routers import auth, documents, jobs, profile, resumes

app = FastAPI(title="JobsHub API")
app.include_router(auth.router)
app.include_router(profile.router)
app.include_router(jobs.router)
app.include_router(resumes.router)
app.include_router(documents.router)


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
