// Maps the backend ExtractionResult (twelve_extract json) onto the front's
// existing Fact / Contradiction / Hypothesis shapes, so every component keeps
// working unchanged whether data is live or the demo golden set.

import { Fact, Contradiction } from "@/lib/types";
import { ExtractionResultJson, FactJson, ContradictionJson } from "@/lib/api";

// derive a display phase + axis position from the temporal anchor
function phaseOf(f: FactJson): { phase: Fact["phase"]; minute?: number; sec?: number; time: string } {
  const t = f.temporal;
  if (t.kind === "timestamp" && t.at) {
    const d = new Date(t.at);
    const hh = d.getUTCHours(), mm = d.getUTCMinutes(), ss = d.getUTCSeconds();
    const time = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
    // crash window heuristic: 14:31–14:33 => second-scale crash phase
    if (hh === 14 && mm >= 31 && mm <= 33) {
      const sec = (mm - 31) * 60 + ss - 54;
      return { phase: "crash", sec: Math.max(0, sec), time };
    }
    return { phase: "day", minute: hh * 60 + mm, time };
  }
  const label = t.label || "";
  // labels that look like clock times land on the day axis
  const m = label.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (m) return { phase: "day", minute: +m[1] * 60 + +m[2], time: label };
  return { phase: "before", time: label || "—" };
}

function docShort(f: FactJson): string {
  return ({
    police_report: "Police report", deposition: "Deposition", medical: "Autopsy",
    ecm: "ECM report", maintenance: "Maintenance file", photo: "Photo",
    policy: "Policy", other: "Document",
  } as Record<string, string>)[f.citation.doc_kind] || f.citation.doc_id;
}

// stable numeric docId from the string doc_id (components key on a number)
function numericDocId(docId: string, map: Map<string, number>): number {
  if (!map.has(docId)) map.set(docId, map.size);
  return map.get(docId)!;
}

export interface AdaptedCase {
  facts: Fact[];
  contradictions: Contradiction[];
  docIndex: { id: number; docId: string; code: string; name: string; pages: string }[];
  summary: Record<string, number>;
}

export function adaptResult(res: ExtractionResultJson): AdaptedCase {
  const docMap = new Map<string, number>();
  const byId = new Map<string, FactJson>();
  res.facts.forEach(f => byId.set(f.id, f));

  const facts: Fact[] = res.facts.map(f => {
    const p = phaseOf(f);
    const excerpt = f.citation.excerpt || "";
    return {
      id: f.id,
      phase: p.phase,
      time: p.time,
      minute: p.minute,
      sec: p.sec,
      status: f.status,
      text: f.text,
      doc: docShort(f),
      docId: numericDocId(f.citation.doc_id, docMap),
      bates: f.citation.bates,
      page: `p.${f.citation.page}`,
      excerpt,
      highlight: excerpt.split("\n")[0]?.slice(0, 60) || excerpt.slice(0, 60),
      confidence: f.confidence,
      extractor: f.extractor,
      verified: f.verified,
    };
  });

  const contradictions: Contradiction[] = res.contradictions.map(c => {
    const a = byId.get(c.fact_a), b = byId.get(c.fact_b);
    return {
      id: c.id,
      open: c.open,
      title: c.rationale,
      a: [a ? docShort(a) : "A", a?.text || ""] as [string, string],
      b: [b ? docShort(b) : "B", b?.text || ""] as [string, string],
    } as Contradiction;
  });

  const docIndex = [...docMap.entries()].map(([docId, id]) => {
    const sample = res.facts.find(f => f.citation.doc_id === docId);
    return {
      id, docId,
      code: docId,
      name: sample ? docShort(sample) : docId,
      pages: `${Math.max(...res.facts.filter(f => f.citation.doc_id === docId).map(f => f.citation.page), 1)} p.`,
    };
  });

  return { facts, contradictions, docIndex, summary: res.summary };
}
