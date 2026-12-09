"""Resume/cover-letter file handling: text extraction from uploads, and rendering structured
data to LaTeX (compiled to PDF with tectonic), DOCX, and Markdown."""

import io
import re
import shutil
import subprocess
import tempfile
import zipfile
from datetime import date
from pathlib import Path

import docx
import jinja2
from docx.shared import Pt
from pypdf import PdfReader

from app.resume_schema import CoverLetter, ResumeData

TEMPLATES_DIR = Path(__file__).parent / "templates"


class DocumentError(Exception):
    """A user-facing problem with a document (bad upload, LaTeX compile failure)."""


# ---- Text extraction --------------------------------------------------------------------------


def extract_text(filename: str, content: bytes) -> str:
    name = filename.lower()
    try:
        if name.endswith(".pdf"):
            reader = PdfReader(io.BytesIO(content))
            text = "\n".join(page.extract_text() or "" for page in reader.pages)
        elif name.endswith(".docx"):
            document = docx.Document(io.BytesIO(content))
            text = "\n".join(p.text for p in document.paragraphs)
            for table in document.tables:  # some resumes put content in tables
                for row in table.rows:
                    text += "\n" + " | ".join(cell.text for cell in row.cells)
        else:
            raise DocumentError("Upload a .pdf or .docx file.")
    except DocumentError:
        raise
    except Exception as exc:
        raise DocumentError(f"Could not read {filename}.") from exc
    text = re.sub(r"[ \t]+", " ", text).strip()
    if len(text) < 50:
        raise DocumentError("Couldn't find text in that file (is it a scanned image?).")
    return text


# ---- LaTeX ------------------------------------------------------------------------------------

_TEX_ESCAPES = {
    "\\": r"\textbackslash{}",
    "&": r"\&",
    "%": r"\%",
    "$": r"\$",
    "#": r"\#",
    "_": r"\_",
    "{": r"\{",
    "}": r"\}",
    "~": r"\textasciitilde{}",
    "^": r"\textasciicircum{}",
}
_TEX_RE = re.compile("|".join(re.escape(k) for k in _TEX_ESCAPES))


def tex_escape(value: object) -> str:
    return _TEX_RE.sub(lambda m: _TEX_ESCAPES[m.group()], str(value or ""))


_env = jinja2.Environment(
    loader=jinja2.FileSystemLoader(TEMPLATES_DIR),
    # LaTeX-friendly delimiters so braces in LaTeX don't clash with Jinja.
    block_start_string="((*",
    block_end_string="*))",
    variable_start_string="(((",
    variable_end_string=")))",
    comment_start_string="((=",
    comment_end_string="=))",
    trim_blocks=True,
    lstrip_blocks=True,
    autoescape=False,
    undefined=jinja2.StrictUndefined,
)
_env.filters["tex"] = tex_escape


def _contact_parts(r: ResumeData) -> list[str]:
    parts = [r.email, r.phone, r.location] + [link.url for link in r.links]
    return [tex_escape(p) for p in parts if p]


def render_resume_tex(resume: ResumeData) -> str:
    return _env.get_template("resume.tex.j2").render(r=resume, contact=_contact_parts(resume))


def render_cover_letter_tex(resume: ResumeData, letter: CoverLetter, company: str) -> str:
    return _env.get_template("cover_letter.tex.j2").render(
        r=resume,
        letter=letter,
        company=company,
        contact=_contact_parts(resume),
        date=date.today().strftime("%B %-d, %Y"),
    )


def compile_pdf(tex_source: str) -> bytes:
    """Compile LaTeX with tectonic. First run downloads LaTeX packages (needs internet)."""
    tectonic = shutil.which("tectonic")
    if tectonic is None:
        raise DocumentError("tectonic is not installed (brew install tectonic).")
    with tempfile.TemporaryDirectory() as tmp:
        tex_path = Path(tmp) / "document.tex"
        tex_path.write_text(tex_source, encoding="utf-8")
        result = subprocess.run(
            [tectonic, "--chatter", "minimal", "--outdir", tmp, str(tex_path)],
            capture_output=True,
            text=True,
            timeout=180,
        )
        pdf_path = Path(tmp) / "document.pdf"
        if result.returncode != 0 or not pdf_path.exists():
            raise DocumentError(
                "LaTeX compile failed:\n" + (result.stderr or result.stdout)[-2000:]
            )
        return pdf_path.read_bytes()


# ---- DOCX -------------------------------------------------------------------------------------


def _docx_new() -> docx.document.Document:
    document = docx.Document()
    style = document.styles["Normal"]
    style.font.name = "Calibri"
    style.font.size = Pt(10.5)
    for section in document.sections:
        section.left_margin = section.right_margin = Pt(43)
        section.top_margin = section.bottom_margin = Pt(43)
    return document


def _docx_bytes(document: docx.document.Document) -> bytes:
    buffer = io.BytesIO()
    document.save(buffer)
    return buffer.getvalue()


def render_resume_docx(r: ResumeData) -> bytes:
    d = _docx_new()
    title = d.add_paragraph()
    title.add_run(r.name).bold = True
    title.runs[0].font.size = Pt(18)
    d.add_paragraph(
        " | ".join(p for p in [r.email, r.phone, r.location, *[x.url for x in r.links]] if p)
    )

    def heading(text: str) -> None:
        d.add_heading(text, level=2)

    if r.summary:
        heading("Summary")
        d.add_paragraph(r.summary)
    if r.experience:
        heading("Experience")
        for job in r.experience:
            p = d.add_paragraph()
            p.add_run(f"{job.title}, {job.company}").bold = True
            dates = " – ".join(x for x in [job.start, job.end] if x)
            if dates:
                p.add_run(f"    {dates}")
            subtitle = " · ".join(x for x in [job.location, job.progression] if x)
            if subtitle:
                d.add_paragraph(subtitle).runs[0].italic = True
            for b in job.bullets:
                d.add_paragraph(b, style="List Bullet")
    if r.projects:
        heading("Projects")
        for proj in r.projects:
            p = d.add_paragraph()
            p.add_run(proj.name).bold = True
            if proj.link:
                p.add_run(f" | {proj.link}")
            for b in proj.bullets:
                d.add_paragraph(b, style="List Bullet")
    if r.education:
        heading("Education")
        for e in r.education:
            p = d.add_paragraph()
            p.add_run(f"{e.degree}, {e.school}").bold = True
            dates = " – ".join(x for x in [e.start, e.end] if x)
            if dates:
                p.add_run(f"    {dates}")
            for item in e.details:
                d.add_paragraph(item, style="List Bullet")
    if r.skills:
        heading("Skills")
        for g in r.skills:
            p = d.add_paragraph()
            p.add_run(f"{g.category}: ").bold = True
            p.add_run(", ".join(g.items))
    if r.certifications:
        heading("Certifications")
        d.add_paragraph(" | ".join(r.certifications))
    return _docx_bytes(d)


def render_cover_letter_docx(r: ResumeData, letter: CoverLetter, company: str) -> bytes:
    d = _docx_new()
    name = d.add_paragraph()
    name.add_run(r.name).bold = True
    d.add_paragraph(" | ".join(p for p in [r.email, r.phone, r.location] if p))
    d.add_paragraph(date.today().strftime("%B %-d, %Y"))
    d.add_paragraph(f"Hiring Team\n{company}")
    d.add_paragraph(letter.greeting)
    for paragraph in letter.paragraphs:
        d.add_paragraph(paragraph)
    d.add_paragraph(f"{letter.closing}\n{r.name}")
    return _docx_bytes(d)


# ---- Bundle -----------------------------------------------------------------------------------


def job_description_markdown(
    title: str, company: str, location: str | None, url: str, body: str
) -> str:
    lines = [f"# {title}", "", f"**Company:** {company}"]
    if location:
        lines.append(f"**Location:** {location}")
    lines += [f"**Posting:** {url}", "", "## Description", "", body or "(no description saved)", ""]
    return "\n".join(lines)


def zip_files(files: dict[str, bytes]) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as zf:
        for name, content in files.items():
            zf.writestr(name, content)
    return buffer.getvalue()
