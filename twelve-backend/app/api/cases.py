from __future__ import annotations

from fastapi import (
    APIRouter, Depends, HTTPException, UploadFile, File, BackgroundTasks, Request, Response, status,
)
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, tenant_filter
from app.api.schemas import CaseCreateIn, CaseOut, DocumentOut, CaseResultOut
from app.core.config import get_settings
from app.db.session import get_db, SessionLocal
from app.db.models import AccessLog, Case, CaseStatus, Document, DocStatus, User
from app.storage.store import get_storage
from app.services.ingest import extract_pages, classify
from app.services.extraction import run_case, retry_document
from app.services.audit import record as audit_record
from app.services.report import case_report_pdf

router = APIRouter(prefix="/cases", tags=["cases"])


def _require_paid(case: Case) -> None:
    """Payment gate (Q). When billing is enabled, a case must be paid before it
    consumes compute. No-op when billing is disabled (pilots/LOIs)."""
    if get_settings().billing_enabled and not case.paid:
        raise HTTPException(status.HTTP_402_PAYMENT_REQUIRED,
                            "payment required before extraction")


def _case_or_404(db: Session, user: User, case_id: str) -> Case:
    case = db.query(Case).filter(Case.id == case_id, tenant_filter(Case, user)).first()
    if not case:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "case not found")
    return case


def _to_out(case: Case) -> CaseOut:
    return CaseOut(
        id=case.id, name=case.name, case_type=case.case_type, status=case.status.value,
        progress=case.progress, error=case.error, created_at=case.created_at,
        documents=[DocumentOut(id=d.id, filename=d.filename, doc_kind=d.doc_kind,
                               pages=d.pages, status=d.status.value, error=d.error)
                   for d in case.documents],
    )


@router.post("", response_model=CaseOut)
def create_case(body: CaseCreateIn, request: Request,
                user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    case = Case(firm_id=user.firm_id, name=body.name, case_type=body.case_type)
    db.add(case); db.commit()
    audit_record(db, firm_id=user.firm_id, user_email=user.email, action="create_case",
                 case_id=case.id, detail=case.name, request=request)
    return _to_out(case)


@router.get("", response_model=list[CaseOut])
def list_cases(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    cases = db.query(Case).filter(tenant_filter(Case, user)).order_by(Case.created_at.desc()).all()
    return [_to_out(c) for c in cases]


@router.get("/{case_id}", response_model=CaseOut)
def get_case(case_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _to_out(_case_or_404(db, user, case_id))


@router.post("/{case_id}/documents", response_model=list[DocumentOut])
async def upload_documents(
    case_id: str,
    files: list[UploadFile] = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Drag-&-drop multi-upload. Classifies each file's type on the way in (E)."""
    case = _case_or_404(db, user, case_id)
    storage = get_storage()
    out: list[DocumentOut] = []
    n = db.query(Document).filter(Document.case_id == case.id).count()
    for f in files:
        data = await f.read()
        n += 1
        key = f"{user.firm_id}/{case.id}/{n:03d}_{f.filename}"
        storage.put(key, data)
        pages = extract_pages(f.filename, data)
        kind = classify(f.filename, pages)
        doc = Document(
            firm_id=user.firm_id, case_id=case.id, filename=f.filename, storage_key=key,
            doc_kind=kind, bates_prefix=f"DOC{n:02d}", pages=len(pages), status=DocStatus.UPLOADED,
        )
        db.add(doc); db.flush()
        out.append(DocumentOut(id=doc.id, filename=doc.filename, doc_kind=doc.doc_kind,
                               pages=doc.pages, status=doc.status.value, error=None))
    case.status = CaseStatus.UPLOADING
    db.commit()
    return out


def _run_case_bg(case_id: str):
    # own session for the background task
    db = SessionLocal()
    try:
        case = db.get(Case, case_id)
        if case:
            run_case(db, case)
    finally:
        db.close()


@router.post("/{case_id}/extract", response_model=CaseOut)
def start_extraction(case_id: str, bg: BackgroundTasks,
                     user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    case = _case_or_404(db, user, case_id)
    if not case.documents:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "no documents uploaded")
    _require_paid(case)                      # pay-to-run gate (Q)
    case.status = CaseStatus.PROCESSING
    case.progress = 1
    db.commit()
    bg.add_task(_run_case_bg, case.id)   # in prod: Celery task instead
    return _to_out(case)


@router.get("/{case_id}/result", response_model=CaseResultOut)
def get_result(case_id: str, request: Request,
               user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    case = _case_or_404(db, user, case_id)
    # payment gate (Q): a ready case unlocks only once paid (unless billing disabled)
    if get_settings().billing_enabled and case.status.value == "ready" and not case.paid:
        raise HTTPException(status.HTTP_402_PAYMENT_REQUIRED, "payment required to unlock this case")
    if case.status.value == "ready":
        audit_record(db, firm_id=user.firm_id, user_email=user.email, action="view_result",
                     case_id=case.id, request=request)
    return CaseResultOut(id=case.id, status=case.status.value, result=case.result)


@router.post("/{case_id}/documents/{doc_id}/retry", response_model=DocumentOut)
def retry_doc(case_id: str, doc_id: str,
              user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    case = _case_or_404(db, user, case_id)
    doc = db.query(Document).filter(Document.id == doc_id, Document.case_id == case.id).first()
    if not doc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "document not found")
    retry_document(db, doc)
    return DocumentOut(id=doc.id, filename=doc.filename, doc_kind=doc.doc_kind,
                       pages=doc.pages, status=doc.status.value, error=doc.error)


@router.post("/{case_id}/add-documents", response_model=CaseOut)
async def add_documents(
    case_id: str,
    request: Request,
    files: list[UploadFile] = File(...),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Add more documents to an existing case; returns the updated case."""
    case = _case_or_404(db, user, case_id)
    storage = get_storage()
    n = db.query(Document).filter(Document.case_id == case.id).count()
    for f in files:
        data = await f.read()
        n += 1
        key = f"{user.firm_id}/{case.id}/{n:03d}_{f.filename}"
        storage.put(key, data)
        pages = extract_pages(f.filename, data)
        kind = classify(f.filename, pages)
        db.add(Document(
            firm_id=user.firm_id, case_id=case.id, filename=f.filename, storage_key=key,
            doc_kind=kind, bates_prefix=f"DOC{n:02d}", pages=len(pages), status=DocStatus.UPLOADED,
        ))
    db.commit()
    db.refresh(case)
    audit_record(db, firm_id=user.firm_id, user_email=user.email, action="add_documents",
                 case_id=case.id, detail=f"{len(files)} file(s)", request=request)
    return _to_out(case)


@router.delete("/{case_id}")
def delete_case(case_id: str, request: Request,
                user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Delete a case and its documents/blobs (data protection, R)."""
    case = _case_or_404(db, user, case_id)
    name = case.name
    try:
        get_storage().delete_prefix(f"{user.firm_id}/{case.id}")
    except Exception:
        pass
    db.delete(case)
    db.commit()
    audit_record(db, firm_id=user.firm_id, user_email=user.email, action="delete_case",
                 case_id=case_id, detail=name, request=request)
    return {"deleted": True}


@router.get("/{case_id}/access-log")
def access_log(case_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Audit trail for a case (data protection, R)."""
    _case_or_404(db, user, case_id)   # tenant check
    rows = (db.query(AccessLog)
            .filter(AccessLog.case_id == case_id, AccessLog.firm_id == user.firm_id)
            .order_by(AccessLog.created_at.desc()).all())
    return [{"at": r.created_at.isoformat() + "Z", "user": r.user_email,
             "action": r.action, "detail": r.detail, "ip": r.ip} for r in rows]


@router.get("/{case_id}/report.pdf")
def report_pdf(case_id: str, request: Request,
               user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Server-side case report PDF (O). Same payment gate as the result."""
    case = _case_or_404(db, user, case_id)
    if get_settings().billing_enabled and case.status.value == "ready" and not case.paid:
        raise HTTPException(status.HTTP_402_PAYMENT_REQUIRED, "payment required to unlock this case")
    pdf = case_report_pdf(case)
    audit_record(db, firm_id=user.firm_id, user_email=user.email, action="download_report",
                 case_id=case.id, request=request)
    return Response(content=pdf, media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="case-{case.id}.pdf"'})
