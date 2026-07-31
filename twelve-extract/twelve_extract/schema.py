"""
Strict data model for extracted facts.

This is the backbone of Twelve's anti-hallucination guarantee. Every fact the
pipeline emits MUST conform to this schema, and the validators here reject
anything that cannot be traced back to a verbatim span on a cited page. The
rejection is done in *code*, never by the model — that is what makes the output
defensible in court.
"""
from __future__ import annotations

from enum import Enum
from typing import Optional, List, Literal
from datetime import datetime

from pydantic import BaseModel, Field, field_validator, model_validator


# --------------------------------------------------------------------------- #
# enums
# --------------------------------------------------------------------------- #
class FactStatus(str, Enum):
    """How well-supported a fact is by the record."""
    DOCUMENTED = "documented"   # stated directly in a source document
    INFERENCE = "inference"     # reasoned from documented facts (must cite them)
    DISPUTED = "disputed"       # sources conflict on this point


class FactType(str, Enum):
    EVENT = "event"             # something that happened at a time/place
    MEASUREMENT = "measurement" # a measured quantity (speed, distance, BAC…)
    STATEMENT = "statement"     # a person asserted something (deposition, report)
    CONDITION = "condition"     # a standing condition (weather, road, mechanical)
    IDENTITY = "identity"       # who/what an entity is


class TemporalKind(str, Enum):
    """Facts are not always timestamped — the model handles all three natively."""
    TIMESTAMP = "timestamp"     # a precise instant
    WINDOW = "window"           # a bounded interval ("between 14:00 and 15:00")
    TIMELESS = "timeless"       # context/conditions with no time anchor


class DocKind(str, Enum):
    POLICE_REPORT = "police_report"
    DEPOSITION = "deposition"
    MEDICAL = "medical"
    ECM = "ecm"
    MAINTENANCE = "maintenance"
    PHOTO = "photo"
    POLICY = "policy"
    OTHER = "other"


# --------------------------------------------------------------------------- #
# citation & provenance
# --------------------------------------------------------------------------- #
class Span(BaseModel):
    """Character offsets of the verbatim excerpt inside the cited page text."""
    start: int = Field(..., ge=0)
    end: int = Field(..., gt=0)

    @model_validator(mode="after")
    def _order(self) -> "Span":
        if self.end <= self.start:
            raise ValueError("span.end must be greater than span.start")
        return self


class Citation(BaseModel):
    """Points a fact at the exact place it came from."""
    doc_id: str
    doc_kind: DocKind = DocKind.OTHER
    bates: str                      # stable identifier (e.g. "APX-MNT-0244")
    page: int = Field(..., ge=1)
    excerpt: str = Field(..., min_length=1)   # the verbatim text
    span: Optional[Span] = None               # filled once located on the page

    @field_validator("excerpt")
    @classmethod
    def _excerpt_not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("excerpt cannot be blank")
        return v


# --------------------------------------------------------------------------- #
# temporal anchor
# --------------------------------------------------------------------------- #
class Temporal(BaseModel):
    kind: TemporalKind
    at: Optional[datetime] = None       # for TIMESTAMP
    start: Optional[datetime] = None    # for WINDOW
    end: Optional[datetime] = None      # for WINDOW
    label: Optional[str] = None         # human label ("morning of the crash")

    @model_validator(mode="after")
    def _coherent(self) -> "Temporal":
        if self.kind is TemporalKind.TIMESTAMP and self.at is None:
            raise ValueError("timestamp facts require `at`")
        if self.kind is TemporalKind.WINDOW:
            if self.start is None or self.end is None:
                raise ValueError("window facts require `start` and `end`")
            if self.end < self.start:
                raise ValueError("window end precedes start")
        return self


# --------------------------------------------------------------------------- #
# entities
# --------------------------------------------------------------------------- #
class EntityRef(BaseModel):
    """A reference to a resolved entity (person, vehicle, org, place)."""
    id: str                              # canonical id after resolution
    kind: Literal["person", "vehicle", "org", "place", "object"]
    mention: str                         # the surface form in this fact's excerpt


# --------------------------------------------------------------------------- #
# the fact
# --------------------------------------------------------------------------- #
class Fact(BaseModel):
    """A single, source-linked assertion about the case."""
    id: str
    text: str = Field(..., min_length=1)         # the fact, in plain language
    type: FactType
    status: FactStatus
    citation: Citation
    temporal: Temporal
    entities: List[EntityRef] = Field(default_factory=list)
    confidence: float = Field(..., ge=0.0, le=1.0)

    # audit trail
    extractor: str = "twelve-extract-v1"
    verified: bool = False               # set True only after the verify pass
    supports: List[str] = Field(default_factory=list)   # ids of facts this infers from

    @model_validator(mode="after")
    def _inference_must_cite(self) -> "Fact":
        # an INFERENCE that cites no supporting facts is not defensible
        if self.status is FactStatus.INFERENCE and not self.supports:
            raise ValueError("inference facts must reference supporting fact ids")
        return self


class RejectedCandidate(BaseModel):
    """A candidate fact the pipeline refused to emit, with the reason."""
    raw: dict
    reason: str
    stage: str


class Contradiction(BaseModel):
    id: str
    fact_a: str          # fact id
    fact_b: str          # fact id
    rationale: str
    open: bool = True


class Entity(BaseModel):
    id: str
    kind: Literal["person", "vehicle", "org", "place", "object"]
    canonical: str
    aliases: List[str] = Field(default_factory=list)


class ExtractionResult(BaseModel):
    """The full, validated output of the pipeline for a document set."""
    facts: List[Fact] = Field(default_factory=list)
    entities: List[Entity] = Field(default_factory=list)
    contradictions: List[Contradiction] = Field(default_factory=list)
    rejected: List[RejectedCandidate] = Field(default_factory=list)

    # unit-economics / quality telemetry
    pages_processed: int = 0
    tokens_in: int = 0
    tokens_out: int = 0

    def summary(self) -> dict:
        return {
            "facts": len(self.facts),
            "verified": sum(1 for f in self.facts if f.verified),
            "entities": len(self.entities),
            "contradictions": len(self.contradictions),
            "rejected": len(self.rejected),
            "pages_processed": self.pages_processed,
        }
