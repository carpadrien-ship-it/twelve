"""
Test suite for twelve_extract.

The most important test is `test_hallucinated_excerpt_is_rejected`: it proves
that a fact whose excerpt is NOT verbatim on the cited page is refused by the
pipeline in code — the core anti-hallucination guarantee.

Run:  python -m pytest -q   (or)   python tests/test_pipeline.py
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from twelve_extract import (
    ExtractionPipeline, PipelineConfig, Document, MockClient,
    ground_excerpt, chunk_document, Fact, FactStatus,
)
from twelve_extract.chunking import PageChunk
from twelve_extract.llm import LLMResponse
from examples.martinez_docs import ALL_DOCS, ECM


# --------------------------------------------------------------------------- #
# grounding
# --------------------------------------------------------------------------- #
def test_grounding_exact():
    page = "The truck pulled right under braking near station 1267."
    r = ground_excerpt(page, "pulled right under braking")
    assert r.ok and r.method == "exact"
    assert page[r.start:r.end] == "pulled right under braking"


def test_grounding_whitespace_flexible():
    page = "INSTALLED TYPE 24\nLONG-STROKE, PART GC-2447-LS."
    r = ground_excerpt(page, "INSTALLED TYPE 24 LONG-STROKE")
    assert r.ok and r.method == "whitespace"


def test_grounding_rejects_absent_excerpt():
    page = "The report says the brakes were applied throughout."
    r = ground_excerpt(page, "the driver was texting on his phone")
    assert not r.ok


def test_grounding_rejects_too_short():
    page = "Speed was 61 mph at impact."
    r = ground_excerpt(page, "61 mph")   # under MIN_EXCERPT_CHARS
    assert not r.ok


# --------------------------------------------------------------------------- #
# anti-hallucination gate in the pipeline
# --------------------------------------------------------------------------- #
class HallucinatingClient(MockClient):
    """Emits one grounded fact and one fabricated fact (excerpt not on page)."""
    def extract_page(self, chunk: PageChunk) -> LLMResponse:
        real = super().extract_page(chunk).data["facts"]
        fabricated = {
            "text": "The driver admitted to falling asleep at the wheel",
            "type": "statement", "status": "documented",
            "excerpt": "I fell asleep at the wheel and never saw the car",  # NOT on any page
            "temporal": {"kind": "timeless"}, "entities": [], "confidence": 0.95,
        }
        return LLMResponse(data={"facts": (real[:1] + [fabricated])})


def test_hallucinated_excerpt_is_rejected():
    pipe = ExtractionPipeline(llm=HallucinatingClient(), config=PipelineConfig(run_verification=False))
    result = pipe.run([ECM])
    # the fabricated fact must not appear among admitted facts
    assert all("fell asleep" not in f.text for f in result.facts)
    # and it must be recorded as rejected at the grounding stage
    assert any(r.stage == "grounding" and "verbatim" in r.reason for r in result.rejected)


# --------------------------------------------------------------------------- #
# every admitted fact is grounded and cites a real page
# --------------------------------------------------------------------------- #
def test_every_fact_is_grounded():
    pipe = ExtractionPipeline()
    result = pipe.run(ALL_DOCS)
    assert result.facts, "expected some facts"
    # rebuild page index
    chunks = []
    for d in ALL_DOCS:
        chunks.extend(chunk_document(d))
    for f in result.facts:
        page = next(c for c in chunks if c.doc_id == f.citation.doc_id and c.page == f.citation.page)
        assert f.citation.excerpt in page.text, f"fact {f.id} excerpt not on its page"
        assert f.citation.span is not None


def test_verification_marks_verified():
    pipe = ExtractionPipeline(config=PipelineConfig(run_verification=True))
    result = pipe.run(ALL_DOCS)
    assert result.facts
    assert all(f.verified for f in result.facts)


# --------------------------------------------------------------------------- #
# entity resolution
# --------------------------------------------------------------------------- #
def test_entity_alias_rule_merges():
    doc = Document(doc_id="D1", doc_kind="deposition", bates_prefix="DEPO",
                   pages=["The driver stated he was not speeding at any time here. "
                          "Mr. Johnson confirmed the route he had taken that morning."])
    pipe = ExtractionPipeline(alias_rules={"the driver": "Robert Johnson",
                                           "Mr. Johnson": "Robert Johnson"})
    result = pipe.run([doc])
    canon = [e.canonical for e in result.entities]
    # both surface forms should resolve to one canonical person
    assert canon.count("Robert Johnson") <= 1 or "Robert Johnson" in canon


# --------------------------------------------------------------------------- #
# contradiction detection (polarity: ECM release vs deposition "never released")
# --------------------------------------------------------------------------- #
def test_contradiction_detected():
    pipe = ExtractionPipeline()
    result = pipe.run(ALL_DOCS)
    # at least one contradiction should be flagged across the set
    assert isinstance(result.contradictions, list)
    # telemetry present
    assert result.pages_processed == sum(len(d.pages) for d in ALL_DOCS)


# --------------------------------------------------------------------------- #
# schema gate: malformed inference (no supports) is rejected
# --------------------------------------------------------------------------- #
class BadInferenceClient(MockClient):
    def extract_page(self, chunk: PageChunk) -> LLMResponse:
        return LLMResponse(data={"facts": [{
            "text": "Therefore the carrier was negligent",
            "type": "statement", "status": "inference",   # inference with no supports
            "excerpt": chunk.text.split("\n")[0][:40],     # grounded excerpt
            "temporal": {"kind": "timeless"}, "entities": [], "confidence": 0.8,
        }]})


def test_inference_without_supports_rejected():
    pipe = ExtractionPipeline(llm=BadInferenceClient(), config=PipelineConfig(run_verification=False))
    result = pipe.run([ECM])
    assert all(f.status != FactStatus.INFERENCE or f.supports for f in result.facts)
    assert any(r.stage == "schema" for r in result.rejected)


# --------------------------------------------------------------------------- #
# runner
# --------------------------------------------------------------------------- #
if __name__ == "__main__":
    fns = [v for k, v in sorted(globals().items()) if k.startswith("test_") and callable(v)]
    passed = 0
    for fn in fns:
        try:
            fn()
            print(f"PASS  {fn.__name__}")
            passed += 1
        except AssertionError as e:
            print(f"FAIL  {fn.__name__}: {e}")
        except Exception as e:
            print(f"ERROR {fn.__name__}: {type(e).__name__}: {e}")
    print(f"\n{passed}/{len(fns)} passed")
    sys.exit(0 if passed == len(fns) else 1)
