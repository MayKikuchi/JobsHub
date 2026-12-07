"""Claude API calls: parse an uploaded resume into structured data, and tailor documents to a job.

Model: claude-opus-5-5 with adaptive thinking and structured outputs (Pydantic). Server-side
refusal fallbacks are enabled so a safety-classifier false positive retries on another model.
"""

import anthropic
from pydantic import BaseModel

from app.config import settings
from app.resume_schema import ResumeData, TailoredDocuments


class AIError(Exception):
    """A user-facing problem calling Claude (missing key, refusal, API error)."""


PARSE_SYSTEM = """You convert resume text into structured data.
Copy the candidate's content faithfully: do not rewrite, embellish, summarize, or invent anything.
Keep dates, titles, company names, and bullet wording exactly as written (fix only obvious
text-extraction artifacts such as broken hyphenation or stray line breaks inside a sentence).
Use an empty string or empty list for anything the resume doesn't contain."""

TAILOR_SYSTEM = """You are an expert technical recruiter and resume writer. You tailor a software
engineer's resume and write a cover letter for one specific job, optimized for applicant tracking
systems (ATS) and AI resume screeners, while staying strictly truthful.

Truthfulness rules (most important; never break these):
- Use ONLY facts found in the candidate's master resume and additional context. Never invent
  employers, titles, dates, degrees, certifications, technologies, metrics, or achievements.
- Never change dates, titles, company names, or degrees.
- Numbers may only appear if they appear in the source material.
- If the job asks for something the candidate doesn't have, leave it out and list it under
  keyword_report.missing. Do not imply experience they don't have.

Tailoring rules:
- Mirror the job description's exact terminology where the candidate's experience truthfully
  supports it (e.g. if they built "GitHub Actions deploy pipelines" and the job says "CI/CD",
  you may say "CI/CD pipelines with GitHub Actions"). ATS matching is literal, so exact
  keywords matter.
- Reorder bullets so the most relevant come first; rephrase for impact with strong action verbs;
  drop bullets that are irrelevant to this job. Aim for one page: about 3-5 bullets for recent
  roles and 1-3 for older ones.
- Summary: 2-3 lines targeted to this role, built only from real experience.
- Skills: put the job's matching skills first, include only skills evidenced in the source
  material, and use standard category names (Languages, Frameworks, Tools, Cloud, Databases).
- Keep standard section names. Keep the candidate's contact information unchanged.

Cover letter rules:
- 3-4 paragraphs, 250-350 words, specific to this company and role. Connect 2-3 of the
  candidate's real accomplishments to the job's needs. No cliches ("I am writing to express my
  interest"), no flattery, no invented facts. Greeting "Dear Hiring Team," unless the posting
  names the hiring manager.

keyword_report: list the 10-25 most important skills, tools, and qualifications from the job
description. "matched" = truthfully supported by the candidate's material; "missing" = not
supported.
notes: 2-4 short sentences on what you changed and why."""


def _client() -> anthropic.Anthropic:
    if not settings.anthropic_api_key:
        raise AIError("Add ANTHROPIC_API_KEY to server/.env, then restart the server.")
    return anthropic.Anthropic(api_key=settings.anthropic_api_key)


def _parse[T: BaseModel](system: str, prompt: str, output: type[T]) -> T:
    try:
        response = _client().beta.messages.parse(
            model=settings.claude_model,
            max_tokens=16000,
            thinking={"type": "adaptive"},
            output_config={"effort": "high"},
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            system=system,
            messages=[{"role": "user", "content": prompt}],
            output_format=output,
        )
    except anthropic.AuthenticationError as exc:
        raise AIError("The Anthropic API key in server/.env was rejected.") from exc
    except anthropic.RateLimitError as exc:
        raise AIError("Claude API rate limit hit. Try again in a minute.") from exc
    except anthropic.APIStatusError as exc:
        raise AIError(f"Claude API error ({exc.status_code}). Try again.") from exc
    except anthropic.APIConnectionError as exc:
        raise AIError("Couldn't reach the Claude API. Check your internet connection.") from exc

    if response.stop_reason == "refusal":
        raise AIError("Claude declined this request. Try again or edit the input.")
    if response.stop_reason == "max_tokens" or response.parsed_output is None:
        raise AIError("Claude's response was incomplete. Try again.")
    return response.parsed_output


def parse_resume(resume_text: str) -> ResumeData:
    return _parse(PARSE_SYSTEM, f"<resume_text>\n{resume_text}\n</resume_text>", ResumeData)


def tailor_documents(
    master: ResumeData,
    additional_context: str,
    job_title: str,
    company: str,
    location: str | None,
    job_description: str,
) -> TailoredDocuments:
    prompt = f"""<master_resume>
{master.model_dump_json(indent=2)}
</master_resume>

<additional_context>
{additional_context or "(none)"}
</additional_context>

<job>
Title: {job_title}
Company: {company}
Location: {location or "(not specified)"}

{job_description or "(no description saved; tailor to the title and company only)"}
</job>

Tailor the resume and write the cover letter for this job."""
    return _parse(TAILOR_SYSTEM, prompt, TailoredDocuments)
