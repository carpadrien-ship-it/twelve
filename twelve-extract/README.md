# twelve_extract — document → validated fact base

The extraction core of **Twelve**. Turns raw case documents into a base of
**source-linked, structurally-validated facts**, with the anti-hallucination
guarantee enforced *in code*, not by a model.

## The guarantee

A fact is admitted **only if** its verbatim excerpt can be located, mechanically,
on the exact page it cites. Three gates, in order:

1. **Grounding gate** (`grounding.py`) — the excerpt must appear verbatim on the
   cited page (exact or whitespace-flexible match). A near-miss is a **rejection**.
   No fuzzy/semantic matching: "close enough" is not admissible.
2. **Confidence floor** — model confidence below the configured threshold is dropped.
3. **Schema gate** (`schema.py`, Pydantic) — the fact must satisfy the strict data
   model (valid citation + span, coherent temporal anchor, and an *inference* must
   cite the facts it was derived from).

Anything refused is kept in `result.rejected` with the stage and reason — an
auditable trail an opposing expert can re-run.

## Install

```bash
pip install -r requirements.txt      # pydantic (required); anthropic (for live)
```

## Use (offline, no key)

```python
from twelve_extract import ExtractionPipeline, Document

doc = Document(doc_id="DOC03", doc_kind="deposition",
               bates_prefix="DEPO-KW", pages=[page1_text, page2_text])

result = ExtractionPipeline().run([doc])
print(result.summary())
for f in result.facts:
    print(f.id, f.status.value, f.text, "→", f.citation.bates, f"p.{f.citation.page}")
```

## Use (production, real Claude)

```python
from twelve_extract import ExtractionPipeline, AnthropicClient, PipelineConfig

pipe = ExtractionPipeline(
    llm=AnthropicClient(model="claude-sonnet-4-5"),
    config=PipelineConfig(run_verification=True),
    alias_rules={"the driver": "Robert Johnson"},   # attorney-confirmed equivalences
)
result = pipe.run(documents)
```

The **only** difference between offline and live is the client passed in; every
downstream stage is identical.

## What the pipeline does

```
documents
  → chunk into pages (traceable offsets)                       chunking.py
  → per page: LLM extracts candidate facts                     llm.py
  → GROUNDING GATE: reject non-verbatim excerpts (in code)     grounding.py
  → build validated Fact objects (Pydantic gate)              schema.py
  → resolve entities ("the driver" = "Mr. Johnson")           entities.py
  → verification pass (re-check each fact vs its excerpt)      pipeline.py
  → detect contradictions (measurement / polarity / antonym)  contradictions.py
  → ExtractionResult (+ token telemetry for unit economics)   schema.py
```

Facts without a timestamp are handled natively: **timestamped**, **windowed**
("between 14:00 and 15:00"), or **timeless** (context/conditions).

## Run the demo & tests

```bash
python examples/run_demo.py            # offline end-to-end on the Martinez set
python examples/run_demo.py --live     # against real Claude (needs ANTHROPIC_API_KEY)
python tests/test_pipeline.py          # 10 tests incl. hallucination-rejection
```

The key test, `test_hallucinated_excerpt_is_rejected`, feeds the pipeline a
fabricated fact whose excerpt is not on any page and asserts it is refused at the
grounding stage.

## Backend integration

`examples/fastapi_integration.py` shows the FastAPI + Celery wiring: enqueue a
case, run the (minutes-long) extraction in a worker with retries, and return a
JSON-serialisable result (`run_extraction()` → dict). Swap Mock→Anthropic by env.

## Files

| file | role |
|------|------|
| `schema.py` | strict Pydantic fact model + validators (structural gate) |
| `grounding.py` | verbatim excerpt matching — the anti-hallucination core |
| `chunking.py` | page normalisation + traceable offsets |
| `llm.py` | `AnthropicClient` (real) and `MockClient` (deterministic, offline) |
| `entities.py` | conservative coreference / entity resolution + merge |
| `contradictions.py` | deterministic conflict detectors (+ optional LLM pass) |
| `pipeline.py` | orchestrator tying the stages together |
