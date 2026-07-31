"""Public, unauthenticated sample case (V) — a read-only golden result so
prospects can see the product without signing up. Computed once, cached."""
from __future__ import annotations

from fastapi import APIRouter

from twelve_extract import (
    ExtractionPipeline, PipelineConfig, Document as XDoc, MockClient,
)

router = APIRouter(prefix="/public", tags=["public"])

_SAMPLE: dict | None = None

_ECM_PAGE = (
    "APEX FREIGHT LINES — ECM DOWNLOAD\n"
    "UNIT 4417 BRAKE OFF at 14:32:01, speed 64 mph, throttle 80%.\n"
    "Clock-corrected timestamp. Hard-brake event logged at 14:32:03."
)
_DEPO_PAGE = (
    "DEPOSITION of the driver.\n"
    "Q. Were you exceeding the limit?\n"
    "A. No sir, I was travelling at sixty-four mph.\n"
    "Sworn testimony, taken under oath."
)


def _build() -> dict:
    docs = [
        XDoc(doc_id="APX-ECM-01", doc_kind="ecm", bates_prefix="APX-ECM", pages=[_ECM_PAGE]),
        XDoc(doc_id="APX-DEPO-01", doc_kind="deposition", bates_prefix="APX-DEPO", pages=[_DEPO_PAGE]),
    ]
    result = ExtractionPipeline(llm=MockClient(), config=PipelineConfig(run_verification=True)).run(docs)
    return {
        "id": "sample",
        "status": "ready",
        "readonly": True,
        "result": {
            "summary": result.summary(),
            "facts": [f.model_dump(mode="json") for f in result.facts],
            "entities": [e.model_dump(mode="json") for e in result.entities],
            "contradictions": [c.model_dump(mode="json") for c in result.contradictions],
            "rejected": [r.model_dump(mode="json") for r in result.rejected],
            "telemetry": {"tokens_in": result.tokens_in, "tokens_out": result.tokens_out},
        },
    }


@router.get("/sample-case")
def sample_case():
    global _SAMPLE
    if _SAMPLE is None:
        _SAMPLE = _build()
    return _SAMPLE
