"""
Structural anti-hallucination — the heart of Twelve.

A candidate fact is admitted ONLY IF its verbatim excerpt can be located, in
code, on the exact page it cites. This check does not ask a model whether the
fact is grounded; it *mechanically verifies* that the quoted text exists in the
source. That distinction is the whole product: opposing counsel can re-run the
same check and get the same answer.

Matching policy (deterministic, in order):
  1. exact substring on the normalised page text            → span from index
  2. whitespace-flexible match (excerpt words in order,      → span over the
     any run of whitespace between them)                        matched region
  3. otherwise → REJECT

We deliberately do NOT do fuzzy/semantic matching: a near-miss is a rejection,
because "close enough" is not admissible.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Optional, Tuple

from .chunking import PageChunk, normalise


@dataclass
class GroundingResult:
    ok: bool
    start: Optional[int] = None
    end: Optional[int] = None
    method: str = ""             # "exact" | "whitespace" | ""
    reason: str = ""             # why it failed, if it failed


# minimum length so a two-word fragment can't spuriously "ground" a fact
MIN_EXCERPT_CHARS = 12


def _whitespace_regex(excerpt: str) -> re.Pattern:
    """Build a regex that matches the excerpt allowing any whitespace runs."""
    tokens = excerpt.split()
    # escape each token; join with \s+ ; allow leading/trailing token to be partial-safe
    pattern = r"\s+".join(re.escape(t) for t in tokens)
    return re.compile(pattern)


def ground_excerpt(page_text: str, excerpt: str) -> GroundingResult:
    """Return where `excerpt` occurs in `page_text`, or why it does not."""
    norm_excerpt = normalise(excerpt)
    if len(norm_excerpt) < MIN_EXCERPT_CHARS:
        return GroundingResult(False, reason=f"excerpt shorter than {MIN_EXCERPT_CHARS} chars")

    # 1) exact substring
    idx = page_text.find(norm_excerpt)
    if idx != -1:
        return GroundingResult(True, idx, idx + len(norm_excerpt), method="exact")

    # 2) whitespace-flexible
    m = _whitespace_regex(norm_excerpt).search(page_text)
    if m:
        return GroundingResult(True, m.start(), m.end(), method="whitespace")

    return GroundingResult(False, reason="excerpt not found verbatim on cited page")


def verify_citation_against_page(chunk: PageChunk, excerpt: str) -> GroundingResult:
    """Convenience wrapper: ground an excerpt against a specific page chunk."""
    return ground_excerpt(chunk.text, excerpt)
