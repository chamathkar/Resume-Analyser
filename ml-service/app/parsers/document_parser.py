"""Resume file validation and text extraction for PDF and DOCX files."""

from __future__ import annotations

import io
import re
import zipfile
from dataclasses import dataclass

import pymupdf
from docx import Document


class DocumentParseError(ValueError):
    """Raised when an uploaded resume cannot be validated or parsed."""

    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.status_code = status_code


@dataclass(frozen=True)
class ParsedDocument:
    file_type: str
    extracted_text: str
    page_count: int | None
    sections: dict[str, str]
    warnings: list[str]


_SECTION_HEADERS = {
    "summary": re.compile(r"^(?:professional\s+summary|summary|profile|objective|about\s+me)\b[:\s]*$", re.I),
    "skills": re.compile(r"^(?:technical\s+skills|core\s+skills|skills|competencies|technologies)\b[:\s]*$", re.I),
    "experience": re.compile(r"^(?:work\s+experience|professional\s+experience|experience|employment\s+history|internships?)\b[:\s]*$", re.I),
    "education": re.compile(r"^(?:education|academic\s+background|qualifications)\b[:\s]*$", re.I),
    "projects": re.compile(r"^(?:projects|key\s+projects|personal\s+projects)\b[:\s]*$", re.I),
    "certifications": re.compile(r"^(?:certifications?|licenses?|awards?)\b[:\s]*$", re.I),
}


def detect_file_type(filename: str, payload: bytes) -> str:
    """Identify PDF or DOCX using magic bytes and archive contents, not extension alone."""
    if not payload:
        raise DocumentParseError("Uploaded file is empty.", status_code=400)

    ext = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""

    if payload.startswith(b"%PDF-"):
        return "pdf"

    if payload.startswith(b"PK\x03\x04"):
        try:
            with zipfile.ZipFile(io.BytesIO(payload)) as zf:
                names = set(zf.namelist())
                if "word/document.xml" in names:
                    return "docx"
        except zipfile.BadZipFile as exc:
            raise DocumentParseError("Uploaded DOCX file is corrupted.", status_code=400) from exc

    if ext in {"pdf", "docx"}:
        raise DocumentParseError(
            f"File content does not match a valid {ext.upper()} document.",
            status_code=400,
        )
    raise DocumentParseError(
        "Unsupported file format. Please upload a PDF or DOCX resume.",
        status_code=415,
    )


def extract_sections(text: str) -> dict[str, str]:
    """Split extracted resume text into common section buckets where headers exist."""
    sections: dict[str, list[str]] = {}
    current = "header"
    sections[current] = []

    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        matched_section = None
        if len(line) <= 50:
            cleaned_header = line.rstrip(":").strip()
            for sec_name, pattern in _SECTION_HEADERS.items():
                if pattern.match(cleaned_header):
                    matched_section = sec_name
                    break
        if matched_section:
            current = matched_section
            sections.setdefault(current, [])
        else:
            sections.setdefault(current, []).append(line)

    return {k: "\n".join(v).strip() for k, v in sections.items() if v}


def _parse_pdf(payload: bytes) -> tuple[str, int, list[str]]:
    try:
        doc = pymupdf.open(stream=payload, filetype="pdf")
    except Exception as exc:
        raise DocumentParseError("Uploaded PDF file is corrupted or unreadable.", status_code=400) from exc

    try:
        if doc.is_encrypted or doc.needs_pass:
            raise DocumentParseError(
                "Encrypted or password-protected PDF files are not supported.",
                status_code=400,
            )
        page_count = len(doc)
        if page_count == 0:
            raise DocumentParseError("Uploaded PDF has zero pages.", status_code=400)

        page_texts: list[str] = []
        for page in doc:
            txt = page.get_text("text") or ""
            if txt.strip():
                page_texts.append(txt.strip())

        combined = "\n\n".join(page_texts).strip()
        if len(combined) < 20:
            raise DocumentParseError(
                "No selectable text could be extracted from this PDF. "
                "Scanned or image-only PDFs require OCR, which is not enabled in this release.",
                status_code=422,
            )
        return combined, page_count, []
    finally:
        doc.close()


def _parse_docx(payload: bytes) -> tuple[str, list[str]]:
    try:
        document = Document(io.BytesIO(payload))
    except Exception as exc:
        raise DocumentParseError("Uploaded DOCX file is corrupted or unreadable.", status_code=400) from exc

    chunks: list[str] = []
    for para in document.paragraphs:
        text = para.text.strip()
        if text:
            chunks.append(text)

    for table in document.tables:
        for row in table.rows:
            row_cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
            if row_cells:
                chunks.append(" | ".join(dict.fromkeys(row_cells)))

    combined = "\n".join(chunks).strip()
    if len(combined) < 20:
        raise DocumentParseError(
            "Uploaded DOCX file contains insufficient readable text.",
            status_code=422,
        )
    return combined, []


def parse_resume_bytes(filename: str, payload: bytes, max_bytes: int) -> ParsedDocument:
    """Validate and extract structured text from PDF or DOCX bytes."""
    if len(payload) > max_bytes:
        max_mb = max_bytes // (1024 * 1024)
        raise DocumentParseError(
            f"File exceeds maximum allowed size of {max_mb} MB.",
            status_code=413,
        )

    file_type = detect_file_type(filename, payload)
    warnings: list[str] = []
    page_count: int | None = None

    if file_type == "pdf":
        text, page_count, warnings = _parse_pdf(payload)
    else:
        text, warnings = _parse_docx(payload)

    sections = extract_sections(text)
    if len(sections) <= 1:
        warnings.append("Standard section headings were not clearly detected; full text was extracted.")

    return ParsedDocument(
        file_type=file_type,
        extracted_text=text,
        page_count=page_count,
        sections=sections,
        warnings=warnings,
    )
