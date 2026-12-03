"""Text normalization and skill-list parsing shared across training and inference."""

from __future__ import annotations

import ast
import json
import re
from typing import Iterable


_WHITESPACE_RE = re.compile(r"\s+")


def normalize_text_for_dedup(text: str | None) -> str:
    """Normalize text by lowercasing and collapsing whitespace for duplicate checks."""
    if not text:
        return ""
    return _WHITESPACE_RE.sub(" ", str(text)).strip().lower()


def clean_text_for_embedding(text: str | None) -> str:
    """Collapse excessive whitespace while keeping case and punctuation for embeddings."""
    if not text:
        return ""
    return _WHITESPACE_RE.sub(" ", str(text)).strip()


def normalize_skill(skill: str) -> str:
    """Normalize a single skill string for consistent matching."""
    return _WHITESPACE_RE.sub(" ", skill).strip().lower()


def parse_skill_list(raw_skills: str | Iterable[str] | None) -> list[str]:
    """Parse a serialized skill list or iterable into deduplicated normalized skills.

    Supports Python list literal strings, JSON arrays, or comma/newline-separated
    strings, as well as Python lists/tuples/sets.
    """
    if raw_skills is None:
        return []

    items: list[str]
    if isinstance(raw_skills, str):
        stripped = raw_skills.strip()
        if not stripped:
            return []
        parsed = None
        if stripped.startswith("[") and stripped.endswith("]"):
            try:
                parsed = ast.literal_eval(stripped)
            except (ValueError, SyntaxError):
                try:
                    parsed = json.loads(stripped)
                except json.JSONDecodeError:
                    parsed = None
        if isinstance(parsed, (list, tuple, set)):
            items = [str(x) for x in parsed]
        else:
            items = re.split(r"[,;\n]+", stripped)
    else:
        items = [str(x) for x in raw_skills]

    seen: set[str] = set()
    result: list[str] = []
    for item in items:
        norm = normalize_skill(item)
        if norm and norm not in seen:
            seen.add(norm)
            result.append(norm)
    return result
