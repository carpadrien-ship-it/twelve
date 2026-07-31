"""
End-to-end demo of the extraction pipeline on the Martinez document set.

Offline by default (MockClient). To run against real Claude:
    export ANTHROPIC_API_KEY=sk-...
    python examples/run_demo.py --live

It prints: admitted facts (with source + span), resolved entities, detected
contradictions, and — importantly — everything the pipeline REFUSED and why.
"""
import sys, os, argparse
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from twelve_extract import ExtractionPipeline, PipelineConfig, AnthropicClient
from examples.martinez_docs import ALL_DOCS


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--live", action="store_true", help="use real Claude API")
    args = ap.parse_args()

    llm = None
    if args.live:
        llm = AnthropicClient(model="claude-sonnet-4-5")
        print(">> LIVE mode: calling Claude\n")
    else:
        print(">> OFFLINE mode: deterministic MockClient (no key needed)\n")

    # attorney-confirmed equivalences feed entity resolution
    alias_rules = {"the driver": "Robert Johnson", "Mr. Johnson": "Robert Johnson"}

    pipe = ExtractionPipeline(llm=llm, alias_rules=alias_rules,
                              config=PipelineConfig(run_verification=True))
    result = pipe.run(ALL_DOCS)

    print("=" * 68)
    print("SUMMARY:", result.summary())
    print("=" * 68)

    print("\nADMITTED FACTS")
    print("-" * 68)
    for f in result.facts:
        tstamp = f.temporal.label or f.temporal.kind.value
        print(f"[{f.id}] ({f.status.value}/{f.type.value}) {f.text}")
        print(f"      src: {f.citation.bates} p.{f.citation.page} "
              f"span[{f.citation.span.start}:{f.citation.span.end}]  verified={f.verified}")
        print(f"      \u201c{f.citation.excerpt.strip()[:90]}\u201d")
        if f.entities:
            print(f"      entities: " + ", ".join(f'{e.mention}->{e.id}' for e in f.entities))
        print()

    print("RESOLVED ENTITIES")
    print("-" * 68)
    for e in result.entities:
        al = f"  (aka {', '.join(e.aliases)})" if e.aliases else ""
        print(f"  {e.id}  {e.kind:7s}  {e.canonical}{al}")

    print("\nCONTRADICTIONS")
    print("-" * 68)
    if not result.contradictions:
        print("  (none detected)")
    for c in result.contradictions:
        fa = next((x for x in result.facts if x.id == c.fact_a), None)
        fb = next((x for x in result.facts if x.id == c.fact_b), None)
        print(f"  {c.id}: {c.rationale}")
        if fa: print(f"     A [{fa.id}] {fa.text[:70]}")
        if fb: print(f"     B [{fb.id}] {fb.text[:70]}")

    print("\nREJECTED (anti-hallucination + gates)")
    print("-" * 68)
    if not result.rejected:
        print("  (nothing rejected)")
    for r in result.rejected:
        raw_text = (r.raw.get("text") or "")[:60]
        print(f"  [{r.stage}] {r.reason}  :: {raw_text}")

    print("\nTELEMETRY (unit economics)")
    print("-" * 68)
    print(f"  pages processed : {result.pages_processed}")
    print(f"  tokens in/out   : {result.tokens_in} / {result.tokens_out}")


if __name__ == "__main__":
    main()
