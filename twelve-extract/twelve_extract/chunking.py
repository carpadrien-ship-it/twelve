"""
Page-level chunking with traceable offsets.

Every downstream fact cites a (doc_id, page, span). To make that possible we
normalise each document into a list of `PageChunk`s, each carrying the exact
page text we will later search for the verbatim excerpt. Normalisation is
deterministic and lossless w.r.t. character positions so spans stay valid.
"""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field
from typing import List, Optional


@dataclass
class PageChunk:
    doc_id: str
    doc_kind: str
    bates: str
    page: int
    text: str                     # normalised page text (what spans index into)
    raw: str = ""                 # original text, kept for display


@dataclass
class Document:
    doc_id: str
    doc_kind: str
    bates_prefix: str
    pages: List[str]              # raw text, one string per page
    # optional per-page bates overrides; else f"{bates_prefix}-{page:04d}"
    page_bates: Optional[List[str]] = None
    chunks: List[PageChunk] = field(default_factory=list)


_WS = re.compile(r"[ \t\u00a0]+")
_NL = re.compile(r"\n{3,}")


def normalise(text: str) -> str:
    """
    Deterministic normalisation used for BOTH the stored page text and the
    verbatim-match check, so an excerpt located here will still be locatable.
    - unicode NFKC (curly quotes, ligatures → canonical)
    - collapse runs of spaces/tabs to a single space
    - collapse 3+ newlines to 2
    - strip trailing spaces per line
    """
    text = unicodedata.normalize("NFKC", text)
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = "\n".join(_WS.sub(" ", line).rstrip() for line in text.split("\n"))
    text = _NL.sub("\n\n", text)
    return text.strip("\n")


def chunk_document(doc: Document) -> List[PageChunk]:
    """Turn a Document's raw pages into normalised, cite-able PageChunks."""
    chunks: List[PageChunk] = []
    for i, raw in enumerate(doc.pages):
        page = i + 1
        bates = (
            doc.page_bates[i]
            if doc.page_bates and i < len(doc.page_bates)
            else f"{doc.bates_prefix}-{page:04d}"
        )
        chunks.append(
            PageChunk(
                doc_id=doc.doc_id,
                doc_kind=doc.doc_kind,
                bates=bates,
                page=page,
                text=normalise(raw),
                raw=raw,
            )
        )
    doc.chunks = chunks
    return chunks


def find_page(chunks: List[PageChunk], doc_id: str, page: int) -> Optional[PageChunk]:
    for c in chunks:
        if c.doc_id == doc_id and c.page == page:
            return c
    return None
