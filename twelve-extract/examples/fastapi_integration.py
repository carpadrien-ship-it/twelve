"""
Reference integration: how the pipeline plugs into the production backend.

This is a stub you can lift into your FastAPI service. It shows:
  - a Celery task that runs the (slow, minutes-long) extraction off the request
  - an endpoint to enqueue a case and one to fetch the validated result
  - swapping MockClient -> AnthropicClient by env

Not executed by the test suite; requires fastapi/celery to actually run.
"""
from __future__ import annotations

import os
from typing import List

# --- pipeline (this package) ---
from twelve_extract import (
    ExtractionPipeline, PipelineConfig, Document, AnthropicClient, MockClient,
)


def build_pipeline() -> ExtractionPipeline:
    live = bool(os.environ.get("ANTHROPIC_API_KEY")) and os.environ.get("TWELVE_LIVE") == "1"
    llm = AnthropicClient(model="claude-sonnet-4-5") if live else MockClient()
    return ExtractionPipeline(llm=llm, config=PipelineConfig(run_verification=True))


def run_extraction(documents: List[Document]) -> dict:
    """Pure function you can call from a worker; returns JSON-able result."""
    result = build_pipeline().run(documents)
    return {
        "summary": result.summary(),
        "facts": [f.model_dump(mode="json") for f in result.facts],
        "entities": [e.model_dump(mode="json") for e in result.entities],
        "contradictions": [c.model_dump(mode="json") for c in result.contradictions],
        "rejected": [r.model_dump(mode="json") for r in result.rejected],
        "telemetry": {"tokens_in": result.tokens_in, "tokens_out": result.tokens_out},
    }


# --------------------------------------------------------------------------- #
# Celery task (uncomment when celery is configured)
# --------------------------------------------------------------------------- #
"""
from celery import Celery
celery_app = Celery("twelve", broker=os.environ["REDIS_URL"], backend=os.environ["REDIS_URL"])

@celery_app.task(bind=True, max_retries=3, default_retry_delay=30)
def extract_case_task(self, case_id: str, docs_payload: list):
    try:
        documents = [Document(**d) for d in docs_payload]
        result = run_extraction(documents)
        # persist result to Postgres, flip case status -> 'ready', send Resend email
        return {"case_id": case_id, **result["summary"]}
    except Exception as exc:
        raise self.retry(exc=exc)   # per-document robustness lives inside run_extraction
"""

# --------------------------------------------------------------------------- #
# FastAPI routes (uncomment when fastapi is configured)
# --------------------------------------------------------------------------- #
"""
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

app = FastAPI(title="Twelve Extraction API")

class DocIn(BaseModel):
    doc_id: str
    doc_kind: str
    bates_prefix: str
    pages: list[str]

class CaseIn(BaseModel):
    case_id: str
    documents: list[DocIn]

@app.post("/cases/{case_id}/extract")
def enqueue(case_id: str, body: CaseIn):
    # multi-tenancy: check firm_id on the case here
    task = extract_case_task.delay(case_id, [d.model_dump() for d in body.documents])
    return {"task_id": task.id, "status": "processing"}

@app.get("/cases/{case_id}/result")
def get_result(case_id: str):
    # load persisted ExtractionResult for this case (and firm)
    raise HTTPException(501, "wire to your DB")
"""
