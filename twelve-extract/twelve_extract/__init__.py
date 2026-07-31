"""
twelve_extract — Twelve's document -> validated fact base pipeline.

The anti-hallucination guarantee is structural: a fact is admitted only if its
verbatim excerpt is located, in code, on the page it cites (see grounding.py).

Quick start (offline, no key):

    from twelve_extract import ExtractionPipeline, Document

    doc = Document(doc_id="DOC03", doc_kind="deposition",
                   bates_prefix="DEPO-KW", pages=[page1_text, page2_text])
    result = ExtractionPipeline().run([doc])
    print(result.summary())

Production (real Claude):

    from twelve_extract import ExtractionPipeline, AnthropicClient
    pipe = ExtractionPipeline(llm=AnthropicClient(model="claude-sonnet-4-5"))
"""
from .schema import (
    Fact, FactStatus, FactType, TemporalKind, DocKind, Citation, Span,
    Temporal, EntityRef, Entity, Contradiction, RejectedCandidate, ExtractionResult,
)
from .chunking import Document, PageChunk, chunk_document, normalise
from .grounding import ground_excerpt, GroundingResult
from .entities import EntityResolver
from .contradictions import ContradictionDetector
from .llm import AnthropicClient, MockClient, LLMClient
from .pipeline import ExtractionPipeline, PipelineConfig

__all__ = [
    "ExtractionPipeline", "PipelineConfig", "Document", "PageChunk",
    "AnthropicClient", "MockClient", "LLMClient",
    "Fact", "FactStatus", "FactType", "TemporalKind", "DocKind",
    "Citation", "Span", "Temporal", "EntityRef", "Entity",
    "Contradiction", "RejectedCandidate", "ExtractionResult",
    "EntityResolver", "ContradictionDetector",
    "ground_excerpt", "GroundingResult", "chunk_document", "normalise",
]
__version__ = "1.0.0"
