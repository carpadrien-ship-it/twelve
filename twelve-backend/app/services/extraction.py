"""
Bridges the DB layer to the twelve_extract pipeline and runs a case, updating
per-document status and case progress. Robust: a failing document is marked
ERROR and skipped; the case still completes with the rest.
"""
from __future__ import annotations

import traceback
from datetime import datetime

from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.models import Case, CaseStatus, Document, DocStatus
from app.storage.store import get_storage
from app.services.ingest import extract_pages

# twelve_extract is a sibling package installed alongside the backend
from twelve_extract import (
    ExtractionPipeline, PipelineConfig, Document as XDoc, AnthropicClient, MockClient,
)

_settings = get_settings()


def _pipeline() -> ExtractionPipeline:
    llm = None
    if _settings.live_extraction and _settings.anthropic_api_key:
        llm = AnthropicClient(model="claude-sonnet-4-5", api_key=_settings.anthropic_api_key)
    else:
        llm = MockClient()
    return ExtractionPipeline(llm=llm, config=PipelineConfig(run_verification=True))


def run_case(db: Session, case: Case) -> None:
    """Synchronous run (call from a worker/BackgroundTask). Updates rows as it goes."""
    storage = get_storage()
    case.status = CaseStatus.PROCESSING
    case.progress = 5
    case.error = None
    db.commit()

    xdocs: list[XDoc] = []
    docs = list(case.documents)
    total = max(1, len(docs))

    for i, d in enumerate(docs):
        try:
            d.status = DocStatus.PROCESSING
            db.commit()
            data = storage.get(d.storage_key)
            pages = extract_pages(d.filename, data)
            d.pages = len(pages)
            xdocs.append(XDoc(
                doc_id=d.id, doc_kind=d.doc_kind or "other",
                bates_prefix=d.bates_prefix or "DOC", pages=pages,
            ))
            d.status = DocStatus.DONE
        except Exception as e:  # per-document robustness
            d.status = DocStatus.ERROR
            d.error = f"{type(e).__name__}: {e}"
        finally:
            case.progress = 5 + int(70 * (i + 1) / total)
            db.commit()

    if not xdocs:
        case.status = CaseStatus.ERROR
        case.error = "no documents could be ingested"
        db.commit()
        return

    try:
        result = _pipeline().run(xdocs)
        case.result = {
            "summary": result.summary(),
            "facts": [f.model_dump(mode="json") for f in result.facts],
            "entities": [e.model_dump(mode="json") for e in result.entities],
            "contradictions": [c.model_dump(mode="json") for c in result.contradictions],
            "rejected": [r.model_dump(mode="json") for r in result.rejected],
            "telemetry": {"tokens_in": result.tokens_in, "tokens_out": result.tokens_out},
        }
        case.progress = 100
        case.status = CaseStatus.READY
    except Exception as e:
        case.status = CaseStatus.ERROR
        case.error = f"{type(e).__name__}: {e}\n{traceback.format_exc()[:800]}"
    finally:
        case.updated_at = datetime.utcnow()
        db.commit()


def retry_document(db: Session, doc: Document) -> None:
    """Relance individuelle d'un document en erreur (I)."""
    doc.status = DocStatus.UPLOADED
    doc.error = None
    db.commit()
