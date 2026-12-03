"""Structured requirement extraction from raw job descriptions."""

from __future__ import annotations

import re
from dataclasses import dataclass

from app.parsers.skill_extractor import SkillExtractor


@dataclass(frozen=True)
class ExtractedJobRequirements:
    job_title: str | None
    required_skills: list[str]
    preferred_skills: list[str]
    experience_requirements: list[str]
    education_requirements: list[str]
    responsibilities: list[str]


_PREFERRED_HEADER_RE = re.compile(
    r"^(?:preferred|nice\s+to\s+have|bonus|desired|optional|plus)\b", re.I
)
_REQUIRED_HEADER_RE = re.compile(
    r"^(?:required|requirements|must\s+have|minimum\s+qualifications|qualifications|skills)\b",
    re.I,
)
_RESP_HEADER_RE = re.compile(
    r"^(?:responsibilities|what\s+you(?:'ll|\s+will)\s+do|duties|key\s+responsibilities)\b",
    re.I,
)
_EXPERIENCE_RE = re.compile(r"\b\d+\+?\s*(?:-\s*\d+\s*)?years?\b", re.I)
_EDUCATION_RE = re.compile(
    r"\b(?:bachelor|master|ph\.?d|b\.?s\.?|m\.?s\.?|b\.?tech|m\.?tech|degree|diploma)\b",
    re.I,
)
_TITLE_PREFIX_RE = re.compile(r"^(?:job\s*title|role|position)\s*:\s*(.+)$", re.I)


def extract_job_requirements(
    job_text: str,
    skill_extractor: SkillExtractor | None,
) -> ExtractedJobRequirements:
    """Extract job title, mandatory vs preferred skills, and requirement lines."""
    lines = [ln.strip() for ln in job_text.splitlines() if ln.strip()]

    job_title: str | None = None
    for line in lines[:5]:
        m = _TITLE_PREFIX_RE.match(line)
        if m:
            job_title = m.group(1).strip()
            break
    if job_title is None and lines:
        first = lines[0]
        if len(first) <= 80 and not set(first).issubset({"-", "=", "*"}):
            job_title = first.rstrip(":").strip()

    required_lines: list[str] = []
    preferred_lines: list[str] = []
    responsibilities: list[str] = []
    experience_reqs: list[str] = []
    education_reqs: list[str] = []

    mode = "general"
    for line in lines:
        clean_header = line.rstrip(":").strip()
        if len(clean_header) <= 60:
            if _PREFERRED_HEADER_RE.match(clean_header):
                mode = "preferred"
                continue
            if _REQUIRED_HEADER_RE.match(clean_header):
                mode = "required"
                continue
            if _RESP_HEADER_RE.match(clean_header):
                mode = "responsibilities"
                continue

        if _EXPERIENCE_RE.search(line) and line not in experience_reqs:
            experience_reqs.append(line.lstrip("-*• ").strip())
        if _EDUCATION_RE.search(line) and line not in education_reqs:
            education_reqs.append(line.lstrip("-*• ").strip())

        if mode == "preferred":
            preferred_lines.append(line)
        elif mode == "responsibilities":
            cleaned = line.lstrip("-*• ").strip()
            if len(cleaned) >= 10:
                responsibilities.append(cleaned)
        else:
            required_lines.append(line)

    if skill_extractor is not None:
        req_text = "\n".join(required_lines) if required_lines else job_text
        pref_text = "\n".join(preferred_lines)
        required_skills = skill_extractor.extract_skills(req_text)
        preferred_raw = skill_extractor.extract_skills(pref_text) if pref_text else []
        req_set = set(required_skills)
        preferred_skills = [s for s in preferred_raw if s not in req_set]
    else:
        required_skills = []
        preferred_skills = []

    return ExtractedJobRequirements(
        job_title=job_title,
        required_skills=required_skills,
        preferred_skills=preferred_skills,
        experience_requirements=experience_reqs[:8],
        education_requirements=education_reqs[:5],
        responsibilities=responsibilities[:10],
    )
