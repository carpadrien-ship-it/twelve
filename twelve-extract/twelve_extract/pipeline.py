"""
The extraction pipeline.

Orchestrates the full document -> validated fact base flow:

    documents
      -> chunk into pages (traceable offsets)
      -> per page: LLM extract candidate facts
      -> GROUNDING GATE: reject any candidate whose excerpt is not verbatim on
         the cited page (anti-hallucination, in code)
      -> build validated Fact objects (Pydantic — second structural gate)
      -> resolve entities
      -> verification pass (re-check each fact against its excerpt)
      -> detect contradictions
      -> ExtractionResult (+ telemetry)

Every stage is deterministic given the same LLM back-end; with MockClient the
whole thing runs offline and is fully unit-testable. Swap in AnthropicClient for
production with zero downstream changes.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import datetime
from typing import List, Optional

from pydantic import ValidationError

from .schema import (
    Citation, DocKind, Entity, ExtractionResult, Fact, FactStatus, FactType,
    RejectedCandidate, Span, Temporal, TemporalKind, EntityRef,
)
from .chunking import Document, PageChunk, chunk_document, find_page
from .grounding import ground_excerpt, MIN_EXCERPT_CHARS
from .entities import EntityResolver
from .contradictions import ContradictionDetector
from .llm import LLMClient, MockClient


@dataclass
class PipelineConfig:
    run_verification: bool = True     # second-pass re-check of each fact
    semantic_contradictions: bool = False
    min_confidence: float = 0.0       # drop facts below this model confidence
    max_facts_per_page: int = 3


class ExtractionPipeline:
    def __init__(self, llm: Optional[LLMClient] = None, config: Optional[PipelineConfig] = None,
                 alias_rules: Optional[dict] = None):
        self.llm = llm or MockClient()
        self.cfg = config or PipelineConfig()
        self.resolver = EntityResolver(alias_rules=alias_rules)
        self.detector = ContradictionDetector(llm=self.llm if self.cfg.semantic_contradictions else None)
        self._fact_seq = 0

    # ------------------------------------------------------------------ #
    def _fid(self) -> str:
        self._fact_seq += 1
        return f"f{self._fact_seq:04d}"

    # ------------------------------------------------------------------ #
    def run(self, documents: List[Document]) -> ExtractionResult:
        result = ExtractionResult()
        all_chunks: List[PageChunk] = []
        for doc in documents:
            all_chunks.extend(chunk_document(doc))

        for chunk in all_chunks:
            result.pages_processed += 1
            self._extract_page(chunk, result)

        # entity resolution across the whole fact base
        result.entities = self.resolver.resolve(result.facts)

        # verification pass
        if self.cfg.run_verification:
            self._verify(all_chunks, result)

        # contradictions (deterministic; semantic optional)
        result.contradictions = self.detector.detect(result.facts)

        return result

    # ------------------------------------------------------------------ #
    def _extract_page(self, chunk: PageChunk, result: ExtractionResult) -> None:
        resp = self.llm.extract_page(chunk)
        result.tokens_in += resp.tokens_in
        result.tokens_out += resp.tokens_out
        for raw in resp.data.get("facts", []):
            self._admit_candidate(raw, chunk, result)

    # ------------------------------------------------------------------ #
    def _admit_candidate(self, raw: dict, chunk: PageChunk, result: ExtractionResult) -> None:
        excerpt = (raw.get("excerpt") or "").strip()

        # --- GATE 1: excerpt present & long enough ---
        if len(excerpt) < MIN_EXCERPT_CHARS:
            result.rejected.append(RejectedCandidate(
                raw=raw, stage="grounding",
                reason=f"excerpt missing or shorter than {MIN_EXCERPT_CHARS} chars"))
            return

        # --- GATE 2: verbatim grounding on the cited page (anti-hallucination) ---
        g = ground_excerpt(chunk.text, excerpt)
        if not g.ok:
            result.rejected.append(RejectedCandidate(
                raw=raw, stage="grounding", reason=g.reason))
            return

        # --- confidence floor ---
        conf = float(raw.get("confidence", 0.0) or 0.0)
        if conf < self.cfg.min_confidence:
            result.rejected.append(RejectedCandidate(
                raw=raw, stage="confidence", reason=f"confidence {conf} below floor"))
            return

        # --- build validated Fact (GATE 3: Pydantic structural validation) ---
        try:
            fact = Fact(
                id=self._fid(),
                text=(raw.get("text") or "").strip(),
                type=FactType(raw.get("type", "condition")),
                status=FactStatus(raw.get("status", "documented")),
                citation=Citation(
                    doc_id=chunk.doc_id,
                    doc_kind=DocKind(chunk.doc_kind) if _is_dockind(chunk.doc_kind) else DocKind.OTHER,
                    bates=chunk.bates,
                    page=chunk.page,
                    excerpt=chunk.text[g.start:g.end],   # store the exact located text
                    span=Span(start=g.start, end=g.end),
                ),
                temporal=_parse_temporal(raw.get("temporal")),
                entities=[EntityRef(id="", kind=e.get("kind", "object"), mention=e.get("mention", ""))
                          for e in raw.get("entities", []) if e.get("mention")],
                confidence=conf,
                extractor="twelve-extract-v1",
            )
        except (ValidationError, ValueError) as e:
            result.rejected.append(RejectedCandidate(raw=raw, stage="schema", reason=str(e)))
            return

        result.facts.append(fact)

    # ------------------------------------------------------------------ #
    def _verify(self, chunks: List[PageChunk], result: ExtractionResult) -> None:
        kept: List[Fact] = []
        for f in result.facts:
            chunk = find_page(chunks, f.citation.doc_id, f.citation.page)
            page_text = chunk.text if chunk else ""
            # cheap structural re-check first
            if f.citation.excerpt not in page_text:
                result.rejected.append(RejectedCandidate(
                    raw={"id": f.id, "text": f.text}, stage="verify",
                    reason="excerpt no longer grounds on re-check"))
                continue
            # optional model verification
            resp = self.llm.verify_fact(f.text, f.citation.excerpt, page_text)
            result.tokens_in += resp.tokens_in
            result.tokens_out += resp.tokens_out
            if resp.data.get("supported", True):
                f.verified = True
                kept.append(f)
            else:
                result.rejected.append(RejectedCandidate(
                    raw={"id": f.id, "text": f.text}, stage="verify",
                    reason=resp.data.get("reason", "model marked unsupported")))
        result.facts = kept


# --------------------------------------------------------------------------- #
# helpers
# --------------------------------------------------------------------------- #
def _is_dockind(v: str) -> bool:
    try:
        DocKind(v)
        return True
    except ValueError:
        return False


def _parse_dt(v) -> Optional[datetime]:
    if not v:
        return None
    if isinstance(v, datetime):
        return v
    try:
        return datetime.fromisoformat(str(v).replace("Z", "+00:00"))
    except ValueError:
        return None


def _parse_temporal(t: Optional[dict]) -> Temporal:
    if not t:
        return Temporal(kind=TemporalKind.TIMELESS)
    kind = TemporalKind(t.get("kind", "timeless"))
    if kind is TemporalKind.TIMESTAMP:
        at = _parse_dt(t.get("at"))
        if at is None:
            # downgrade gracefully rather than crash: no real timestamp → timeless
            return Temporal(kind=TemporalKind.TIMELESS, label=t.get("label"))
        return Temporal(kind=kind, at=at, label=t.get("label"))
    if kind is TemporalKind.WINDOW:
        s, e = _parse_dt(t.get("start")), _parse_dt(t.get("end"))
        if s is None or e is None or e < s:
            return Temporal(kind=TemporalKind.TIMELESS, label=t.get("label"))
        return Temporal(kind=kind, start=s, end=e, label=t.get("label"))
    return Temporal(kind=TemporalKind.TIMELESS, label=t.get("label"))
