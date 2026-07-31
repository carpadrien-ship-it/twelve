"use client";
import { useEffect, useRef, useMemo } from "react";
import { X } from "lucide-react";
import { DOCUMENTS } from "@/lib/data";
import { useCaseData } from "@/lib/caseData";

// Full deposited-document viewer: renders the exhibit as a stack of scanned pages
// (PDF-style), opens at the page holding the target fact, highlights that passage
// in yellow, and auto-scrolls to it. All extracted facts for the doc are placed on
// their own pages; the rest is realistic filler so the record reads as a real file.
export function FullDoc({ docId, focusBates, onClose }: { docId: number; focusBates?: string; onClose: () => void }) {
  const { facts: allFacts, docIndex } = useCaseData();
  const di = docIndex.find(x => x.id === docId);
  const doc = DOCUMENTS.find(d => d.id === docId) ?? (di ? { id: di.id, code: di.code, name: di.name, pages: di.pages, note: "" } as any : { id: docId, code: `DOC${docId}`, name: "Document", pages: "24 p.", note: "" } as any);
  const total = parseInt(doc.pages) || 24;
  const facts = useMemo(() => allFacts.filter(f => f.docId === docId), [allFacts, docId]);

  // map facts to page numbers parsed from their `page` field ("p.31" -> 31)
  const factByPage = useMemo(() => {
    const m = new Map<number, typeof facts[number]>();
    facts.forEach(f => { const n = parseInt(String(f.page).replace(/[^0-9]/g, "")); if (n) m.set(n, f); });
    return m;
  }, [facts]);

  const focusFact = facts.find(f => f.bates === focusBates) ?? facts[0];
  const focusPage = focusFact ? parseInt(String(focusFact.page).replace(/[^0-9]/g, "")) || 1 : 1;

  // show a compact window of pages around the focus (a 240-page depo can't fully render)
  const first = Math.max(1, focusPage - 3);
  const last = Math.min(total, Math.max(focusPage + 4, first + 8));
  const pages = Array.from({ length: last - first + 1 }, (_, i) => first + i);

  const markRef = useRef<HTMLDivElement>(null);
  useEffect(() => { const t = setTimeout(() => markRef.current?.scrollIntoView({ block: "center", behavior: "smooth" }), 120); return () => clearTimeout(t); }, [focusBates, docId]);

  return (
    <div className="fixed inset-0 z-[60] bg-ink/55 backdrop-blur-sm flex flex-col" onClick={onClose}>
      {/* toolbar */}
      <div className="flex items-center gap-3 px-6 h-14 bg-card border-b border-line flex-shrink-0" onClick={e => e.stopPropagation()}>
        <div className="font-semibold text-[14px] tracking-tightish">{doc.name}</div>
        <div className="font-mono num text-[10px] text-ink-3">{doc.code} · {doc.pages} · certified copy</div>
        <div className="font-mono text-[10px] text-sig ml-2">opened at p.{focusPage}{focusBates ? ` · ${focusBates}` : ""}</div>
        <div className="flex-1" />
        <button onClick={onClose} className="text-ink-4 hover:text-ink"><X size={18} /></button>
      </div>

      {/* page stack */}
      <div className="flex-1 overflow-auto py-8" onClick={e => e.stopPropagation()}>
        <div className="max-w-[720px] mx-auto flex flex-col gap-6">
          {first > 1 && <div className="text-center font-mono text-[10px] text-paper/70">— pages 1–{first - 1} omitted —</div>}
          {pages.map(pn => {
            const fact = factByPage.get(pn);
            const isFocus = pn === focusPage;
            return <Page key={pn} doc={doc} pageNum={pn} total={total} fact={fact} isFocus={isFocus} markRef={isFocus ? markRef : undefined} />;
          })}
          {last < total && <div className="text-center font-mono text-[10px] text-paper/70">— pages {last + 1}–{total} omitted —</div>}
        </div>
      </div>
    </div>
  );
}

function Page({ doc, pageNum, total, fact, isFocus, markRef }: { doc: any; pageNum: number; total: number; fact?: any; isFocus?: boolean; markRef?: React.RefObject<HTMLDivElement> }) {
  // deterministic filler lines (seeded by page number — no Math.random in render)
  const filler = fillerLines(doc.id * 1000 + pageNum);
  const excerptLines: string[] = fact ? String(fact.excerpt).split("\n") : [];
  const hlParts: string[] = fact ? String(fact.highlight).split("\n").filter(Boolean) : [];

  return (
    <div className={"bg-white rounded-md shadow-s3 border relative " + (isFocus ? "border-sig ring-2 ring-sig/30" : "border-line")}>
      {/* page chrome */}
      <div className="scanstamp absolute right-7 top-6 text-[8px] px-2 py-1 rounded-sm">CERTIFIED COPY</div>
      <div className="px-12 pt-9 pb-12 font-mono text-[11px] leading-[1.85] text-[#2b3040] min-h-[420px]">
        <div className="text-[9px] text-ink-4 mb-5 flex justify-between"><span>{doc.name.toUpperCase()}</span><span>{doc.code} — p.{pageNum} of {total}</span></div>

        {/* if this page carries an extracted fact, render its real excerpt with yellow highlight */}
        {fact ? (
          <>
            {filler.slice(0, 3).map((l, i) => <div key={`a${i}`} className="text-[#7a8091]">{l}</div>)}
            <div ref={markRef} className="my-3">
              {excerptLines.map((l, i) => {
                const y = hlParts.find(h => l.includes(h));
                if (y) { const idx = l.indexOf(y); return <div key={i}>{l.slice(0, idx)}<mark className="bg-[#FFE785] rounded-sm px-1 py-0.5">{y}</mark>{l.slice(idx + y.length)}</div>; }
                return <div key={i}>{l || "\u00a0"}</div>;
              })}
            </div>
            <div className="font-mono text-[9px] text-ink-4 mt-2">— {fact.bates} · extracted &amp; source-verified —</div>
            {filler.slice(3, 7).map((l, i) => <div key={`b${i}`} className="text-[#7a8091] mt-1">{l}</div>)}
          </>
        ) : (
          filler.map((l, i) => <div key={i} className={i % 5 === 4 ? "text-[#7a8091] mb-2" : "text-[#7a8091]"}>{l}</div>)
        )}
      </div>
    </div>
  );
}

// deterministic pseudo-text (seeded) so pages look like a real transcript/report
function fillerLines(seed: number): string[] {
  const Q = ["Q.", "A.", "Q.", "A.", "Q.", "A."];
  const frags = [
    "Directing your attention to the morning of the incident, please continue.",
    "To the best of my recollection, yes, that is correct.",
    "And at that point, what did you observe with respect to the vehicle?",
    "I have reviewed the maintenance records and they reflect the entry noted.",
    "Let the record reflect the witness is referring to Exhibit 34.",
    "That would be consistent with the standard operating procedure in effect.",
    "I could not say with certainty; my memory of the sequence is limited.",
    "The disposition on that report was recorded as monitor, not repair.",
    "Objection, form. You may answer if you understand the question.",
    "We had discussed the schedule for the recheck at the following interval.",
    "The measurement was taken at the location marked on the diagram.",
    "No further changes were made to the configuration after that date.",
  ];
  const out: string[] = [];
  let s = seed;
  for (let i = 0; i < 20; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; const f = frags[s % frags.length]; out.push(`${Q[i % Q.length]} ${f}`); }
  return out;
}
