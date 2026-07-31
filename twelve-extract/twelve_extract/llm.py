"""
LLM client abstraction.

Two interchangeable back-ends behind one interface:

  * AnthropicClient — real Claude API calls (used in production). Requires
    `anthropic` installed and ANTHROPIC_API_KEY set.
  * MockClient — deterministic, offline. It "extracts" by pulling real sentences
    out of the page text, so the anti-hallucination check passes and the whole
    pipeline can be exercised and tested without network or keys.

Both return the SAME JSON shape, so swapping them changes nothing downstream.
Extraction prompts force JSON-only output with a strict schema and demand that
every `excerpt` be copied verbatim from the provided page.
"""
from __future__ import annotations

import json
import os
import re
from dataclasses import dataclass, field
from typing import List, Optional, Protocol

from .chunking import PageChunk


# --------------------------------------------------------------------------- #
# interface
# --------------------------------------------------------------------------- #
@dataclass
class LLMResponse:
    data: dict
    tokens_in: int = 0
    tokens_out: int = 0


class LLMClient(Protocol):
    def extract_page(self, chunk: PageChunk) -> LLMResponse: ...
    def verify_fact(self, fact_text: str, excerpt: str, page_text: str) -> LLMResponse: ...


# --------------------------------------------------------------------------- #
# prompts
# --------------------------------------------------------------------------- #
EXTRACT_SYSTEM = (
    "You are a forensic legal-document extractor. You return ONLY valid JSON, no "
    "prose, no markdown. You never invent content. Every `excerpt` you output MUST "
    "be copied character-for-character from the PAGE TEXT provided; if you cannot "
    "quote it verbatim, do not emit the fact."
)

EXTRACT_SCHEMA_HINT = """Return JSON of the form:
{"facts":[{"text": "<plain-language fact>",
           "type": "event|measurement|statement|condition|identity",
           "status": "documented|inference|disputed",
           "excerpt": "<VERBATIM span copied from the page>",
           "temporal": {"kind":"timestamp|window|timeless",
                        "at":"<ISO8601 or null>",
                        "start":"<ISO8601 or null>","end":"<ISO8601 or null>",
                        "label":"<optional>"},
           "entities": [{"kind":"person|vehicle|org|place|object","mention":"<surface form>"}],
           "confidence": 0.0-1.0}]}
Only include facts actually supported by the page. Prefer fewer, well-grounded facts."""


def build_extract_prompt(chunk: PageChunk) -> str:
    return (
        f"DOCUMENT: {chunk.doc_id}  KIND: {chunk.doc_kind}  "
        f"BATES: {chunk.bates}  PAGE: {chunk.page}\n\n"
        f"{EXTRACT_SCHEMA_HINT}\n\n"
        f"PAGE TEXT (quote excerpts verbatim from here):\n\"\"\"\n{chunk.text}\n\"\"\""
    )


VERIFY_SYSTEM = (
    "You are a verification checker. Given a fact, its cited excerpt, and the page "
    "text, answer ONLY JSON: {\"supported\": true|false, \"reason\": \"...\"}. "
    "The fact is supported only if the excerpt appears on the page AND the fact is a "
    "faithful reading of that excerpt (no overstatement)."
)


# --------------------------------------------------------------------------- #
# real Anthropic client
# --------------------------------------------------------------------------- #
class AnthropicClient:
    def __init__(self, model: str = "claude-sonnet-4-5", api_key: Optional[str] = None,
                 max_tokens: int = 2000):
        try:
            import anthropic  # noqa
        except ImportError as e:  # pragma: no cover
            raise RuntimeError(
                "anthropic package not installed. `pip install anthropic` or use MockClient."
            ) from e
        import anthropic
        self._anthropic = anthropic
        self.client = anthropic.Anthropic(api_key=api_key or os.environ.get("ANTHROPIC_API_KEY"))
        self.model = model
        self.max_tokens = max_tokens

    def _call(self, system: str, user: str) -> LLMResponse:
        msg = self.client.messages.create(
            model=self.model,
            max_tokens=self.max_tokens,
            system=system,
            messages=[{"role": "user", "content": user}],
        )
        text = "".join(b.text for b in msg.content if getattr(b, "type", "") == "text")
        data = _loads_json(text)
        usage = getattr(msg, "usage", None)
        return LLMResponse(
            data=data,
            tokens_in=getattr(usage, "input_tokens", 0) if usage else 0,
            tokens_out=getattr(usage, "output_tokens", 0) if usage else 0,
        )

    def extract_page(self, chunk: PageChunk) -> LLMResponse:
        return self._call(EXTRACT_SYSTEM, build_extract_prompt(chunk))

    def verify_fact(self, fact_text: str, excerpt: str, page_text: str) -> LLMResponse:
        user = (
            f'FACT: {fact_text}\nEXCERPT: "{excerpt}"\n\nPAGE:\n"""\n{page_text}\n"""'
        )
        return self._call(VERIFY_SYSTEM, user)


# --------------------------------------------------------------------------- #
# deterministic mock client (offline)
# --------------------------------------------------------------------------- #
_SENT = re.compile(r"[^.\n]*[.!?](?=\s|$)|[^\n]+")


class MockClient:
    """
    Offline stand-in. It selects real sentences from the page as excerpts, so the
    grounding check passes. It is deterministic: same page in → same facts out.
    Good enough to exercise every downstream stage and to unit-test the pipeline.
    """

    def __init__(self, max_facts_per_page: int = 3):
        self.max_facts_per_page = max_facts_per_page

    def extract_page(self, chunk: PageChunk) -> LLMResponse:
        sentences = [s.strip() for s in _SENT.findall(chunk.text) if len(s.strip()) >= 18]
        facts = []
        for s in sentences[: self.max_facts_per_page]:
            facts.append(
                {
                    "text": _sentence_to_fact(s),
                    "type": _guess_type(s),
                    "status": "documented",
                    "excerpt": s,                         # verbatim from the page
                    "temporal": _guess_temporal(s),
                    "entities": _guess_entities(s),
                    "confidence": 0.86,
                }
            )
        # tokens approximated for telemetry parity
        return LLMResponse(data={"facts": facts},
                           tokens_in=len(chunk.text) // 4,
                           tokens_out=sum(len(f["excerpt"]) for f in facts) // 4)

    def verify_fact(self, fact_text: str, excerpt: str, page_text: str) -> LLMResponse:
        supported = excerpt.strip() in page_text
        return LLMResponse(data={"supported": supported,
                                 "reason": "excerpt present" if supported else "excerpt absent"})


# --------------------------------------------------------------------------- #
# mock heuristics (deterministic)
# --------------------------------------------------------------------------- #
_TIME_RE = re.compile(r"\b([01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?\b")
_MEASURE_RE = re.compile(r"\b\d+(?:\.\d+)?\s?(mph|km/h|ft|feet|m|meters|g|kg|lb|%|psi)\b", re.I)
_SAYS_RE = re.compile(r"\b(state[sd]?|testif|report|deposition|declared|said|Q\.|A\.)\b", re.I)


def _sentence_to_fact(s: str) -> str:
    s = s.strip().rstrip(".")
    return s[0].upper() + s[1:] if s else s


def _guess_type(s: str) -> str:
    if _MEASURE_RE.search(s):
        return "measurement"
    if _SAYS_RE.search(s):
        return "statement"
    if _TIME_RE.search(s):
        return "event"
    return "condition"


def _guess_temporal(s: str) -> dict:
    m = _TIME_RE.search(s)
    if m:
        return {"kind": "timestamp", "at": None, "start": None, "end": None, "label": m.group(0)}
    return {"kind": "timeless", "at": None, "start": None, "end": None, "label": None}


def _guess_entities(s: str) -> list:
    ents = []
    # named persons: honorific + Name, or two capitalised words (First Last).
    for m in re.finditer(r"\b(?:Mr|Mrs|Ms|Dr|Officer|Sgt|Det)\.?\s+([A-Z][a-z]+)\b", s):
        ents.append({"kind": "person", "mention": m.group(0)})
    for m in re.finditer(r"\b([A-Z][a-z]+\s[A-Z][a-z]+)\b", s):
        if not m.group(1).startswith(("Driver Report", "Work Order")):
            ents.append({"kind": "person", "mention": m.group(1)})
    # vehicles / units
    for m in re.finditer(r"\b(?:UNIT|Unit)\s+(\d{3,4})\b", s):
        ents.append({"kind": "vehicle", "mention": m.group(0)})
    # de-dupe, cap
    seen = set(); out = []
    for e in ents:
        k = e["mention"].lower()
        if k not in seen:
            seen.add(k); out.append(e)
    return out[:3]


# --------------------------------------------------------------------------- #
# helpers
# --------------------------------------------------------------------------- #
def _loads_json(text: str) -> dict:
    """Tolerant JSON loader: strips markdown fences and finds the JSON object."""
    text = text.strip()
    text = re.sub(r"^```(?:json)?|```$", "", text, flags=re.M).strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        start = text.find("{")
        end = text.rfind("}")
        if start != -1 and end != -1 and end > start:
            return json.loads(text[start : end + 1])
        raise
