"""Deterministic skill and evidence extraction from raw resume and job text."""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Iterable, Sequence

from app.feature_engineering.text_cleaning import normalize_skill


_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+|\n+")


class SkillExtractor:
    """Matches known normalized skills against raw text using word boundaries."""

    def __init__(self, vocabulary: Iterable[str]) -> None:
        cleaned = sorted(
            {normalize_skill(s) for s in vocabulary if s and len(normalize_skill(s)) >= 2},
            key=len,
            reverse=True,
        )
        self.vocabulary: list[str] = cleaned
        if cleaned:
            escaped = [re.escape(term) for term in cleaned]
            # Sort longest-first so multi-word skills match before sub-phrases.
            # Allow trailing sentence punctuation (e.g. "SQL.") while blocking dotted identifiers (e.g. "Node.js").
            pattern = r"(?<![A-Za-z0-9_+#])(?:" + "|".join(escaped) + r")(?![A-Za-z0-9_+#]|\.[A-Za-z0-9_])"
            self._pattern: re.Pattern[str] | None = re.compile(pattern, re.IGNORECASE)
        else:
            self._pattern = None

    @classmethod
    def from_json(cls, path: str | Path) -> "SkillExtractor":
        with Path(path).open("r", encoding="utf-8") as fh:
            data = json.load(fh)
        skills = data["skills"] if isinstance(data, dict) else data
        return cls(skills)

    def save_json(self, path: str | Path) -> None:
        out_path = Path(path)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        with out_path.open("w", encoding="utf-8") as fh:
            json.dump({"count": len(self.vocabulary), "skills": self.vocabulary}, fh, indent=2)

    def extract_skills(self, text: str) -> list[str]:
        """Extract deduplicated normalized skills found in raw text."""
        if not text or self._pattern is None:
            return []
        seen: set[str] = set()
        found: list[str] = []
        for match in self._pattern.finditer(text):
            norm = normalize_skill(match.group(0))
            if norm and norm not in seen:
                seen.add(norm)
                found.append(norm)
        return found


def extract_evidence_snippets(
    resume_text: str,
    target_skills: Sequence[str],
    max_snippets: int = 8,
) -> list[dict[str, str]]:
    """Return short resume sentences/lines that mention matched or required skills."""
    if not resume_text or not target_skills:
        return []

    raw_chunks = [c.strip() for c in _SENTENCE_SPLIT_RE.split(resume_text) if len(c.strip()) >= 15]
    evidence: list[dict[str, str]] = []
    seen_snippets: set[str] = set()

    for skill in target_skills:
        if len(evidence) >= max_snippets:
            break
        skill_norm = normalize_skill(skill)
        if not skill_norm:
            continue
        skill_re = re.compile(
            r"(?<![A-Za-z0-9_+#])" + re.escape(skill_norm) + r"(?![A-Za-z0-9_+#]|\.[A-Za-z0-9_])",
            re.IGNORECASE,
        )
        for chunk in raw_chunks:
            if skill_re.search(chunk):
                snippet = re.sub(r"\s+", " ", chunk)[:260]
                if snippet not in seen_snippets:
                    seen_snippets.add(snippet)
                    evidence.append(
                        {
                            "requirement": skill_norm,
                            "resume_evidence": snippet,
                        }
                    )
                    break

    return evidence
