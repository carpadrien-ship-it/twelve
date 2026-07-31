"""
Ingestion: bytes -> pages[] -> classified doc_kind.

- PDF parsed with PyMuPDF if available; falls back to plain-text decode.
- Classification uses Claude when live, else a deterministic keyword classifier.
Both paths return the same shape so the pipeline is agnostic.
"""
from __future__ import annotations

import re
from typing import List

from app.core.config import get_settings

_settings = get_settings()

DOC_KINDS = ["police_report", "deposition", "medical", "ecm", "maintenance", "photo", "policy", "other"]


def extract_pages(filename: str, data: bytes) -> List[str]:
    lower = filename.lower()
    if lower.endswith(".pdf"):
        return _pdf_pages(data)
    if lower.endswith((".txt", ".md", ".csv")):
        return _text_pages(data.decode("utf-8", errors="replace"))
    if lower.endswith((".png", ".jpg", ".jpeg", ".webp")):
        return ["[image document — vision extraction pending]"]
    # docx and others: best-effort text
    try:
        return _text_pages(data.decode("utf-8", errors="replace"))
    except Exception:
        return ["[unsupported format]"]


def _pdf_pages(data: bytes) -> List[str]:
    try:
        import fitz  # PyMuPDF
    except ImportError:
        # no PDF lib available: return a single decoded blob
        return _text_pages(data.decode("latin-1", errors="replace"))
    pages: List[str] = []
    with fitz.open(stream=data, filetype="pdf") as doc:
        for p in doc:
            pages.append(p.get_text())
    return pages or ["[empty pdf]"]


def _text_pages(text: str, page_chars: int = 3000) -> List[str]:
    # split long text into page-sized chunks on paragraph boundaries
    if "\f" in text:  # form-feed = real page breaks
        return [p for p in text.split("\f")]
    paras = text.split("\n\n")
    pages, buf = [], ""
    for para in paras:
        if len(buf) + len(para) > page_chars and buf:
            pages.append(buf.strip()); buf = ""
        buf += para + "\n\n"
    if buf.strip():
        pages.append(buf.strip())
    return pages or [text]


# --------------------------------------------------------------------------- #
# classification
# --------------------------------------------------------------------------- #
_KEYWORDS = {
    "ecm": ["ecm", "brake off", "brake on", "mph", "throttle", "clock-corrected"],
    "maintenance": ["work order", "dvir", "brake chamber", "wo-", "inspection", "disposition"],
    "deposition": ["q.", "a.", "deposition", "testified", "sworn"],
    "police_report": ["cr-3", "crash report", "contributing factor", "officer", "citation"],
    "medical": ["autopsy", "injury", "medical examiner", "cause of death", "toxicology"],
    "policy": ["policy", "section", "§", "procedure", "manual"],
    "photo": ["[image"],
}


def classify(filename: str, pages: List[str]) -> str:
    if _settings.live_extraction and _settings.anthropic_api_key:
        try:
            return _classify_live(filename, pages)
        except Exception:
            pass
    return _classify_keywords(pages)


def _classify_keywords(pages: List[str]) -> str:
    text = " ".join(pages[:3]).lower()
    best, score = "other", 0
    for kind, kws in _KEYWORDS.items():
        s = sum(text.count(k) for k in kws)
        if s > score:
            best, score = kind, s
    return best


def _classify_live(filename: str, pages: List[str]) -> str:
    import anthropic
    client = anthropic.Anthropic(api_key=_settings.anthropic_api_key)
    sample = "\n".join(pages[:2])[:4000]
    msg = client.messages.create(
        model=_settings.classifier_model, max_tokens=20,
        system=f"Classify the legal document into exactly one of: {', '.join(DOC_KINDS)}. Reply with the label only.",
        messages=[{"role": "user", "content": f"FILENAME: {filename}\n\n{sample}"}],
    )
    label = "".join(b.text for b in msg.content if getattr(b, "type", "") == "text").strip().lower()
    return label if label in DOC_KINDS else "other"
