"use client";
import { useEffect, useRef, useState } from "react";
import { HYPOTHESES, CONTRADICTIONS, MISSING, DOCUMENTS } from "@/lib/data";
import { FACTS } from "@/lib/facts";
import { useStore, NotePin } from "@/lib/store";
import { useCaseData } from "@/lib/caseData";
import { motion, useInView } from "framer-motion";

const toneChip: Record<string, string> = { vio: "bg-vio-bg text-vio", warn: "bg-warn-bg text-warn", mut: "bg-line-2 text-ink-3" };

export function Hypotheses({ onReveal }: { onReveal: () => void }) {
  const { userHyps, addHyp, removeHyp, dirty, regenerate, regenSeq } = useStore();
  const [detail, setDetail] = useState<any | null>(null);
  const [adding, setAdding] = useState(false);
  return (
    <div className="p-[22px_26px]">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[19px] font-semibold tracking-tightish">Hypotheses</h1>
          <p className="text-ink-3 text-[12.5px] mt-0.5">Every reading of the record — from the strongest to the far-fetched — scored so nothing is assumed away. Values reflect Texas proportionate responsibility (51% bar).</p>
        </div>
        <button onClick={() => setAdding(v => !v)} className="text-[12px] font-semibold px-3 py-1.5 rounded-lg bg-ink text-white hover:bg-ink/90 whitespace-nowrap">+ Add my hypothesis</button>
      </div>

      {/* stale after a correction — recompute is explicit, never automatic (L) */}
      {dirty && (
        <div className="mt-3 flex items-center gap-3 px-3.5 py-2 rounded-lg bg-warn-bg border border-warn/30">
          <span className="text-[11.5px] text-ink-2">These scores were computed before your latest correction to the record. Regenerate to re-score against the corrected facts.</span>
          <div className="flex-1" />
          <button onClick={regenerate} className="text-[11.5px] font-semibold px-3 py-1.5 rounded-lg bg-ink text-white hover:bg-sig whitespace-nowrap">Regenerate hypotheses</button>
        </div>
      )}

      {adding && <AddHyp onClose={() => setAdding(false)} onSave={h => { addHyp(h); setAdding(false); }} />}

      <div key={regenSeq} className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
        {HYPOTHESES.map(h => <HypCard key={h.key} h={h} onDetail={() => setDetail(h)} />)}
      </div>

      {userHyps.length > 0 && (
        <div className="mt-6">
          <div className="font-mono text-[9px] uppercase tracking-[.12em] text-sig mb-2.5">My hypotheses · {userHyps.length}</div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {userHyps.map(h => (
              <div key={h.id} className="bg-card border border-sig/40 rounded-xl p-[15px_17px] shadow-s1">
                <div className="flex justify-between items-start gap-2"><h3 className="text-[13px] font-semibold leading-snug tracking-tightish">{h.title}</h3><button onClick={() => removeHyp(h.id)} className="text-ink-4 hover:text-bad text-[13px]">✕</button></div>
                <div className="flex items-center gap-2.5 mt-2.5"><div className="flex-1 h-[5px] bg-line-2 rounded-full overflow-hidden"><div className="h-full rounded-full bg-sig" style={{ width: `${h.pct}%` }} /></div><span className="font-mono num text-[12.5px] font-semibold">{h.pct}%</span></div>
                <div className="mt-2 font-mono text-[9px] uppercase tracking-wide text-ink-3">Supporting documents</div>
                <div className="mt-1">{h.docs.map(d => { const doc = DOCUMENTS.find(x => x.id === d); return <span key={d} className="inline-block text-[10px] rounded-full px-2 py-0.5 mr-1 mb-1 border border-line bg-paper">{doc?.code ?? d}</span>; })}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {detail && <HypDetail h={detail} onClose={() => setDetail(null)} onReveal={onReveal} />}
    </div>
  );
}

function HypCard({ h, onDetail }: { h: any; onDetail: () => void }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const color = h.pct >= 84 ? "#0E7A4B" : h.pct >= 61 ? "#B0620A" : h.pct >= 22 ? "#C02626" : "#8B92A6";
  return (
    <div ref={ref} className={"bg-card border rounded-xl p-[15px_17px] flex flex-col gap-2.5 shadow-s1 " + (h.lead ? "border-sig ring-[3px] ring-sig-bg" : "border-line")}>
      <div className="flex justify-between items-center">
        <span className="font-mono num text-[9px] tracking-[.1em] text-ink-3">{h.key} · COMPATIBILITY</span>
        <div className="flex items-center gap-2">
          {h.lead && <span className="font-mono text-[8.5px] uppercase tracking-wide px-2 py-0.5 rounded-full bg-sig-bg text-sig">Highest fit · not pleaded</span>}
          <NotePin category="Hypotheses" refId={h.key} refLabel={h.title} />
        </div>
      </div>
      <h3 className="text-[13px] font-semibold leading-snug tracking-tightish">{h.title}</h3>
      <div className="flex items-center gap-2.5">
        <div className="flex-1 h-[5px] bg-line-2 rounded-full overflow-hidden">
          <motion.div initial={{ width: 0 }} animate={{ width: inView ? `${h.pct}%` : 0 }} transition={{ duration: .8, ease: [.2, .7, .3, 1] }} className="h-full rounded-full" style={{ background: color }} />
        </div>
        <span className="font-mono num text-[12.5px] font-semibold min-w-[34px] text-right">{h.pct}%</span>
      </div>
      <div className="font-mono text-[10px] p-[7px_10px] bg-paper rounded-lg text-ink-2 leading-relaxed">{h.value}</div>
      <Sec label="Supporting" items={h.supporting} />
      <Sec label="Against" items={h.against} neg />
      <div className="text-[11px] text-ink-2 border-t border-line-2 pt-2 leading-normal">{h.note}</div>
      <button onClick={onDetail} className="text-[11.5px] font-semibold text-sig hover:underline text-left">Full scoring & mechanism →</button>
    </div>
  );
}

function Sec({ label, items, neg }: { label: string; items: string[]; neg?: boolean }) {
  return (
    <div>
      <b className="font-mono text-[8px] tracking-[.11em] uppercase text-ink-3 block mb-1">{label}</b>
      {items.map((s, i) => <span key={i} className={"inline-block text-[10px] rounded-full px-2 py-0.5 mr-1 mb-1 border " + (neg ? "border-bad-bg bg-bad-bg text-bad" : "border-line bg-paper")}>{s}</span>)}
    </div>
  );
}

// ---- detailed mechanism + scoring modal ----
function HypDetail({ h, onClose, onReveal }: { h: any; onClose: () => void; onReveal: () => void }) {
  const color = h.pct >= 84 ? "#0E7A4B" : h.pct >= 61 ? "#B0620A" : h.pct >= 22 ? "#C02626" : "#8B92A6";
  const steps = mechanismFor(h.key);
  return (
    <Overlay onClose={onClose}>
      <div className="bg-paper rounded-[18px] max-w-[760px] w-[94%] max-h-[88vh] overflow-auto shadow-s3">
        <div className="flex items-start justify-between gap-3 p-5 border-b border-line sticky top-0 bg-paper z-10">
          <div>
            <div className="font-mono num text-[9px] tracking-[.1em] text-ink-3">{h.key} · FULL SCORING</div>
            <h2 className="text-[16px] font-semibold tracking-tightish mt-0.5 max-w-[560px]">{h.title}</h2>
          </div>
          <div className="text-right"><div className="font-mono num text-[22px] font-semibold" style={{ color }}>{h.pct}%</div><div className="font-mono text-[8.5px] text-ink-3">compatibility</div></div>
        </div>
        <div className="p-5">
          {/* mechanism schematic */}
          <div className="font-mono text-[9px] uppercase tracking-[.12em] text-ink-3 mb-2">Mechanism</div>
          <div className="bg-card border border-line rounded-xl p-4 mb-4">
            <div className="flex flex-col gap-0">
              {steps.map((st, i) => (
                <div key={i} className="flex gap-3">
                  <div className="flex flex-col items-center">
                    <div className="w-7 h-7 rounded-full flex items-center justify-center font-mono text-[11px] font-semibold text-white flex-shrink-0" style={{ background: color }}>{i + 1}</div>
                    {i < steps.length - 1 && <div className="w-[2px] flex-1 min-h-[22px]" style={{ background: color, opacity: .3 }} />}
                  </div>
                  <div className="pb-4">
                    <div className="text-[12.5px] font-semibold leading-snug">{st.t}</div>
                    <div className="text-[11.5px] text-ink-2 leading-relaxed mt-0.5">{st.d}</div>
                    {st.src && <div className="font-mono text-[9px] text-sig mt-1">{st.src}</div>}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-4">
            <div className="bg-card border border-line rounded-xl p-3.5">
              <div className="font-mono text-[8.5px] uppercase tracking-[.11em] text-ink-3 mb-2">What supports it</div>
              {h.supporting.map((x: string, i: number) => <div key={i} className="text-[11px] leading-normal flex gap-1.5 mb-1"><span className="text-ok mt-[3px]">+</span>{x}</div>)}
            </div>
            <div className="bg-card border border-line rounded-xl p-3.5">
              <div className="font-mono text-[8.5px] uppercase tracking-[.11em] text-ink-3 mb-2">What cuts against it</div>
              {h.against.map((x: string, i: number) => <div key={i} className="text-[11px] leading-normal flex gap-1.5 mb-1"><span className="text-bad mt-[3px]">−</span>{x}</div>)}
            </div>
          </div>

          <div className="bg-paper border border-line rounded-xl p-3.5 mb-4">
            <div className="font-mono text-[8.5px] uppercase tracking-[.11em] text-ink-3 mb-1.5">How the score is derived</div>
            <p className="text-[11.5px] text-ink-2 leading-relaxed">Compatibility is the share of the {247} indexed facts consistent with this reading, weighted by evidentiary strength (physical &gt; documentary &gt; testimonial) and reduced by each unresolved contradiction the reading requires. {h.note}</p>
          </div>

          {h.lead && <button onClick={() => { onClose(); onReveal(); }} className="text-[12px] font-semibold text-sig hover:underline">See the three documents establishing the mechanism →</button>}
        </div>
      </div>
    </Overlay>
  );
}

function mechanismFor(key: string): { t: string; d: string; src?: string }[] {
  if (key === "H-C") return [
    { t: "Mismatched brake chamber installed", d: "A long-stroke right-front chamber is fitted opposite a standard left — unequal braking force front-axle.", src: "WO-8841 · p.244" },
    { t: "Pull reported in writing, three times", d: "Driver logs a right pull under braking on three DVIRs in four weeks; each closed “monitor,” diagnostic step never opened.", src: "APX-MNT-0244 · DVIR ×3" },
    { t: "Brake application on the day", d: "ECM shows braking begins; unequal force pulls the tractor right, consistent with the geometry.", src: "ECM §4.1" },
    { t: "Correction left across the lane line", d: "Driver oversteers left to recover; yaw marks originate in lane 3 and sweep toward lane 2.", src: "CR-3 P1→P3" },
    { t: "Front-right of tractor strikes Accord left-rear", d: "Contact geometry and the autopsy's lateral injury vector match a left-side intrusion, not a frontal hit.", src: "CR-3 · Autopsy §V" },
  ];
  if (key === "H-A") return [
    { t: "Defense theory: Accord changes lanes", d: "Driver and CR-3 factor 19 assert the Accord moved from center into the truck's lane.", src: "Johnson p.117 · CR-3" },
    { t: "No physical trace of that move", d: "There are no Accord lane-change marks; the truck's own marks begin in lane 3 before contact.", src: "CR-3 measurements" },
    { t: "Damage pairing is inconsistent", d: "FR→LB contact is incompatible with an Accord cutting in from the left.", src: "CR-3 damage table" },
    { t: "Second witness contradicts it", d: "Wu states the Accord never left its lane.", src: "Wu p.27" },
  ];
  return [
    { t: "Reading retained for completeness", d: "This reading is scored against the full record so the team has a 100% view of what is possible — including low-probability and defense-raised theories.", },
    { t: "Where it meets the evidence", d: "See supporting items below.", },
    { t: "Where it fails", d: "See the against items; each unresolved conflict lowers the score.", },
  ];
}

function AddHyp({ onClose, onSave }: { onClose: () => void; onSave: (h: { title: string; docs: number[]; pct: number }) => void }) {
  const [title, setTitle] = useState("");
  const [docs, setDocs] = useState<number[]>([]);
  const toggle = (id: number) => setDocs(v => v.includes(id) ? v.filter(x => x !== id) : [...v, id]);
  // simple transparent estimate: more supporting docs -> higher estimated compatibility
  const pct = Math.min(90, 12 + docs.length * 11);
  return (
    <div className="bg-card border border-sig rounded-xl p-4 mt-4 shadow-s1">
      <div className="font-mono text-[9px] uppercase tracking-wide text-ink-3 mb-2">New hypothesis</div>
      <input value={title} onChange={e => setTitle(e.target.value)} placeholder="State your hypothesis…" className="w-full text-[13px] border border-line rounded-lg px-3 py-2 mb-3 outline-none focus:border-sig" />
      <div className="font-mono text-[9px] uppercase tracking-wide text-ink-3 mb-1.5">Select the documents that support it — click to add</div>
      <div className="flex flex-wrap gap-1.5 max-h-[120px] overflow-auto mb-3">
        {DOCUMENTS.map(d => (
          <button key={d.id} onClick={() => toggle(d.id)} className={"text-[10.5px] rounded-full px-2.5 py-1 border transition-colors " + (docs.includes(d.id) ? "bg-sig text-white border-sig" : "border-line bg-paper hover:border-ink-4")}>{d.code}</button>
        ))}
      </div>
      <div className="flex items-center justify-between">
        <div className="text-[11.5px] text-ink-2">Estimated compatibility <b className="font-mono">{pct}%</b> <span className="text-ink-4">· from {docs.length} supporting doc{docs.length === 1 ? "" : "s"}</span></div>
        <div className="flex gap-2">
          <button onClick={onClose} className="text-[12px] px-3 py-1.5 text-ink-3">Cancel</button>
          <button onClick={() => { if (title.trim()) onSave({ title: title.trim(), docs, pct }); }} className="text-[12px] font-semibold px-3 py-1.5 rounded-lg bg-sig text-white">Save hypothesis</button>
        </div>
      </div>
    </div>
  );
}

export function Contradictions() {
  const { userContras, addContra, removeContra } = useStore();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState(""); const [a, setA] = useState(""); const [b, setB] = useState("");
  const { contradictions: SRC_CONTRAS } = useCaseData();
  const CONTRAS = SRC_CONTRAS.length ? SRC_CONTRAS : CONTRADICTIONS;
  const open = CONTRAS.filter(c => c.open);
  const resolved = CONTRAS.filter(c => !c.open);
  return (
    <div className="p-[22px_26px]">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[19px] font-semibold tracking-tightish">Contradictions</h1>
          <p className="text-ink-3 text-[12.5px] mt-0.5">{open.length} open · {resolved.length} resolved — resolved items remain on the record.</p>
        </div>
        <button onClick={() => setAdding(v => !v)} className="text-[12px] font-semibold px-3 py-1.5 rounded-lg bg-ink text-white hover:bg-ink/90">+ Add my contradiction</button>
      </div>

      {adding && (
        <div className="bg-card border border-sig rounded-xl p-4 mt-4 shadow-s1">
          <div className="font-mono text-[9px] uppercase tracking-wide text-ink-3 mb-2">New contradiction</div>
          <input value={title} onChange={e => setTitle(e.target.value)} placeholder="Title (what is in conflict)" className="w-full text-[13px] border border-line rounded-lg px-3 py-2 mb-2 outline-none focus:border-sig" />
          <div className="grid grid-cols-2 gap-2">
            <textarea value={a} onChange={e => setA(e.target.value)} placeholder="Side A (source + statement)" className="h-20 text-[12px] border border-line rounded-lg p-2 outline-none focus:border-sig resize-none" />
            <textarea value={b} onChange={e => setB(e.target.value)} placeholder="Side B (source + statement)" className="h-20 text-[12px] border border-line rounded-lg p-2 outline-none focus:border-sig resize-none" />
          </div>
          <div className="flex justify-end gap-2 mt-2">
            <button onClick={() => setAdding(false)} className="text-[12px] px-3 py-1.5 text-ink-3">Cancel</button>
            <button onClick={() => { if (title.trim()) { addContra({ title: title.trim(), a: a.trim(), b: b.trim() }); setTitle(""); setA(""); setB(""); setAdding(false); } }} className="text-[12px] font-semibold px-3 py-1.5 rounded-lg bg-sig text-white">Save</button>
          </div>
        </div>
      )}

      {/* two columns full width: open | resolved */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mt-4">
        <div>
          <div className="font-mono text-[9px] uppercase tracking-[.12em] text-bad mb-2.5">Open · {open.length}</div>
          {open.map(c => <ConCard key={c.id} c={c} />)}
        </div>
        <div>
          <div className="font-mono text-[9px] uppercase tracking-[.12em] text-ink-3 mb-2.5">Resolved · {resolved.length}</div>
          {resolved.map(c => <ConCard key={c.id} c={c} resolved />)}
        </div>
      </div>

      {userContras.length > 0 && (
        <div className="mt-6">
          <div className="font-mono text-[9px] uppercase tracking-[.12em] text-sig mb-2.5">My contradictions · {userContras.length}</div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {userContras.map(c => (
              <div key={c.id} className="bg-card border border-sig/40 rounded-xl p-[13px_16px] shadow-s1">
                <div className="flex justify-between items-center mb-2.5"><b className="text-[12.5px]">{c.title}</b><button onClick={() => removeContra(c.id)} className="text-ink-4 hover:text-bad text-[13px]">✕</button></div>
                <div className="grid grid-cols-[1fr_28px_1fr] gap-1.5"><Side who="Side A" text={c.a} /><div className="flex items-center justify-center font-mono text-[8.5px] text-ink-4">VS</div><Side who="Side B" text={c.b} /></div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
function ConCard({ c, resolved }: { c: any; resolved?: boolean }) {
  return (
    <div className={"bg-card border border-line rounded-xl p-[13px_16px] mb-3 shadow-s1 " + (resolved ? "opacity-90" : "")}>
      <div className="flex justify-between items-center mb-2.5">
        <b className="text-[12.5px]">{c.id} — {c.title}</b>
        <NotePin category="Contradictions" refId={c.id} refLabel={c.title} />
      </div>
      <div className="grid grid-cols-[1fr_28px_1fr] gap-1.5">
        <Side who={c.a[0]} text={c.a[1]} />
        <div className="flex items-center justify-center font-mono text-[8.5px] text-ink-4">VS</div>
        <Side who={c.b[0]} text={c.b[1]} />
      </div>
      {c.resolution && <div className="mt-2 text-[11px] bg-ok-bg rounded-lg p-[8px_11px] text-[#0A5C39] leading-normal">{c.resolution}</div>}
    </div>
  );
}
function Side({ who, text }: { who: string; text: string }) {
  return <div className="bg-paper border border-line rounded-[9px] p-[9px_11px] text-[11px] leading-normal"><span className="font-mono text-[8.5px] tracking-wide uppercase text-ink-3 block mb-1">{who}</span>{text}</div>;
}

export function Missing() {
  return (
    <div className="p-[22px_26px] max-w-[820px]">
      <h1 className="text-[19px] font-semibold tracking-tightish">Missing items</h1>
      <p className="text-ink-3 text-[12.5px] mt-0.5">Referenced-but-absent documents, unexplained gaps, and sealed items — classified separately.</p>
      <div className="mt-3.5">
        {MISSING.map(m => (
          <div key={m.id} className="bg-card border border-line rounded-xl p-[13px_16px] mb-2.5 shadow-s1">
            <div className="flex justify-between items-center mb-2">
              <b className="text-[12.5px]">{m.id} — {m.title}</b>
              <div className="flex items-center gap-2">
                <span className={"font-mono text-[8.5px] uppercase tracking-wide px-1.5 py-0.5 rounded-full " + toneChip[m.tone]}>{m.tag}</span>
                <NotePin category="Missing" refId={m.id} refLabel={m.title} />
              </div>
            </div>
            <div className="text-[11.5px] leading-relaxed text-ink-2">{m.body}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

interface NewDoc { name: string; pages: number; heavy: boolean; }
export function Documents({ onOpen }: { onOpen: (id: number) => void }) {
  const [extra, setExtra] = useState<{ id: number; name: string; pages: number }[]>([]);
  const [adding, setAdding] = useState(false);
  const [proc, setProc] = useState<null | { name: string; pct: number; etaSec: number }>(null);

  function ingest(name: string, pages: number) {
    // heavy doc (>800 pages) => long processing; light => ~1 min. Demo compresses time but shows the real ETA.
    const heavy = pages > 800;
    const etaSec = heavy ? 20 * 60 : 60;
    setProc({ name, pct: 0, etaSec });
    setAdding(false);
    const started = Date.now();
    const durMs = heavy ? 4200 : 2200; // compressed wall-clock for the demo
    const iv = setInterval(() => {
      const p = Math.min(1, (Date.now() - started) / durMs);
      setProc({ name, pct: p, etaSec: Math.ceil(etaSec * (1 - p)) });
      if (p >= 1) {
        clearInterval(iv);
        setExtra(v => [...v, { id: 1000 + v.length, name, pages }]);
        setProc(null);
      }
    }, 90);
  }

  const total = 5714 + extra.reduce((a, d) => a + d.pages, 0);
  return (
    <div className="p-[22px_26px]">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[19px] font-semibold tracking-tightish">Documents</h1>
          <p className="text-ink-3 text-[12.5px] mt-0.5 num">{21 + extra.length} documents · {total.toLocaleString("en-US")} pages</p>
        </div>
        <button onClick={() => setAdding(v => !v)} className="text-[12px] font-semibold px-3 py-1.5 rounded-lg bg-ink text-white hover:bg-ink/90">+ Add document</button>
      </div>

      {adding && <AddDoc onIngest={ingest} onClose={() => setAdding(false)} />}

      {proc && (
        <div className="bg-card border border-sig rounded-xl p-4 mt-4 shadow-s1">
          <div className="flex items-center justify-between mb-2">
            <div className="text-[12.5px] font-semibold">Processing “{proc.name}”…</div>
            <div className="font-mono text-[10px] text-ink-3">~{proc.etaSec >= 60 ? `${Math.ceil(proc.etaSec / 60)} min` : `${proc.etaSec}s`} remaining</div>
          </div>
          <div className="h-[6px] bg-line-2 rounded-full overflow-hidden"><div className="h-full bg-sig rounded-full transition-all" style={{ width: `${Math.round(proc.pct * 100)}%` }} /></div>
          <div className="font-mono text-[9.5px] text-ink-3 mt-2">Extracting text · indexing facts · checking against existing record · updating timeline, contradictions & hypotheses</div>
        </div>
      )}

      <div className="grid gap-2.5 mt-3.5" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(210px,1fr))" }}>
        {DOCUMENTS.map(d => (
          <div key={d.id} className="group bg-card border border-line rounded-xl p-[12px_14px] text-left shadow-s1 hover:shadow-s2 hover:border-ink-4 transition-all cursor-pointer" onClick={() => onOpen(d.id)}>
            <div className="font-semibold text-[12px] leading-snug tracking-tightish">{d.name}</div>
            <div className="font-mono num text-[9px] text-ink-3 mt-1.5">{d.code} · {d.pages}</div>
            {d.note && <div className="mt-1.5 text-[9.5px] text-ink-3 font-mono leading-normal"><b className="text-vio">◆</b> {d.note}</div>}
            <div className="mt-2 pt-2 border-t border-line-2 flex justify-end opacity-0 group-hover:opacity-100 transition-opacity" onClick={e => e.stopPropagation()}>
              <NotePin category="Documents" refId={d.code} refLabel={d.name} />
            </div>
          </div>
        ))}
        {extra.map(d => (
          <div key={d.id} className="bg-card border border-sig/40 rounded-xl p-[12px_14px] text-left shadow-s1">
            <div className="font-semibold text-[12px] leading-snug tracking-tightish">{d.name}</div>
            <div className="font-mono num text-[9px] text-ink-3 mt-1.5">NEW · {d.pages} pp</div>
            <div className="mt-1.5 text-[9.5px] text-ok font-mono">✓ indexed · record updated</div>
          </div>
        ))}
      </div>
    </div>
  );
}
function AddDoc({ onIngest, onClose }: { onIngest: (name: string, pages: number) => void; onClose: () => void }) {
  const [name, setName] = useState("");
  const [pages, setPages] = useState("120");
  return (
    <div className="bg-card border border-sig rounded-xl p-4 mt-4 shadow-s1">
      <div className="font-mono text-[9px] uppercase tracking-wide text-ink-3 mb-2">New document arriving in the matter</div>
      <div className="flex gap-2">
        <input value={name} onChange={e => setName(e.target.value)} placeholder="Document name (e.g. Supplemental DVIR batch)" className="flex-1 text-[13px] border border-line rounded-lg px-3 py-2 outline-none focus:border-sig" />
        <input value={pages} onChange={e => setPages(e.target.value.replace(/[^0-9]/g, ""))} placeholder="Pages" className="w-24 text-[13px] border border-line rounded-lg px-3 py-2 outline-none focus:border-sig" />
      </div>
      <div className="flex items-center justify-between mt-2">
        <div className="text-[11px] text-ink-4">Light files finish in about a minute; large productions can take up to ~20 minutes to fully index.</div>
        <div className="flex gap-2">
          <button onClick={onClose} className="text-[12px] px-3 py-1.5 text-ink-3">Cancel</button>
          <button onClick={() => { const p = parseInt(pages || "0", 10); if (name.trim() && p > 0) onIngest(name.trim(), p); }} className="text-[12px] font-semibold px-3 py-1.5 rounded-lg bg-sig text-white">Ingest</button>
        </div>
      </div>
    </div>
  );
}

export function DocViewer({ id, focusBates, onClose, onFact, onOpenFullDoc }: { id: number; focusBates?: string; onClose: () => void; onFact: (bates: string) => void; onOpenFullDoc: (id: number, bates?: string) => void }) {
  const { facts: allFacts, docIndex } = useCaseData();
  const d = DOCUMENTS.find(x => x.id === id) ?? (() => { const di = docIndex.find(x => x.id === id); return di ? { id: di.id, code: di.code, name: di.name, pages: di.pages, note: "" } as any : { id, code: `DOC${id}`, name: "Document", pages: "", note: "" } as any; })();
  const rel = allFacts.filter(f => f.docId === id);
  const [q, setQ] = useState("");
  const [focus, setFocus] = useState<string | null>(focusBates ?? (rel[0]?.bates ?? null));

  // keyword + idea search across this doc's extracted passages.
  // The query is tokenised and expanded with a small semantic map so an *idea*
  // ("the witness seems shaken") matches passages that use related words
  // ("stressed", "shaking", "blurry"), not just literal substrings.
  const ql = q.trim().toLowerCase();
  const scored = ql
    ? rel.map(f => ({ f, s: ideaScore(ql, `${f.text} ${f.excerpt} ${f.doc}`) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).map(x => x.f)
    : rel;
  const hits = scored;
  const active = rel.find(f => f.bates === focus) ?? hits[0] ?? rel[0];

  return (
    <Overlay onClose={onClose}>
      <div className="bg-paper rounded-[18px] max-w-[860px] w-[94%] max-h-[88vh] overflow-hidden p-0 shadow-s3 flex flex-col">
        <div className="flex items-center gap-3 px-5 py-3 border-b border-line">
          <div><div className="font-semibold text-[15px] tracking-tightish">{d.name}</div><div className="font-mono num text-[10px] text-ink-3 mt-0.5">{d.code} · {d.pages}</div></div>
          <div className="flex-1" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search this document by keyword or idea…" className="w-[280px] text-[12px] px-3 py-1.5 rounded-lg border border-line bg-card outline-none focus:border-sig focus:ring-2 focus:ring-sig-bg" />
          <button onClick={onClose} className="text-ink-4 hover:text-ink text-[16px] px-1.5">✕</button>
        </div>
        <div className="grid grid-cols-[240px_1fr] flex-1 min-h-0">
          {/* passage list */}
          <div className="border-r border-line overflow-auto p-2 bg-paper-2/40">
            {hits.length === 0 && <div className="text-ink-3 text-[12px] p-3">No passage matches “{q}”.</div>}
            {hits.map(f => (
              <button key={f.id} onClick={() => setFocus(f.bates)} className={"w-full text-left rounded-lg p-2.5 mb-1.5 border transition-all " + (active?.bates === f.bates ? "border-sig bg-sig-bg" : "border-transparent hover:bg-card")}>
                <div className="font-mono num text-[9px] text-ink-3">{f.bates} · {f.page}</div>
                <div className="text-[11.5px] leading-snug mt-1 line-clamp-3">{f.text}</div>
              </button>
            ))}
          </div>
          {/* scanned page with highlight */}
          <div className="overflow-auto p-5">
            {active ? <ScanView fact={active} query={q} /> : <div className="text-ink-3 text-[12.5px]">Select a passage.</div>}
            {active && (
              <div className="mt-3 flex flex-col gap-1.5 max-w-[280px]">
                <button onClick={() => { onClose(); onFact(active.bates); }} className="w-full flex items-center justify-center gap-1.5 text-[11px] font-semibold py-1.5 rounded-lg bg-ink text-white hover:bg-sig transition-colors">Open in timeline · {active.time}</button>
                <button onClick={() => onOpenFullDoc(active.docId, active.bates)} className="w-full flex items-center justify-center gap-1.5 text-[11px] font-semibold py-1.5 rounded-lg bg-card border border-line hover:border-sig hover:text-sig transition-colors">Open in the document</button>
              </div>
            )}
          </div>
        </div>
      </div>
    </Overlay>
  );
}

// lightweight semantic expansion: map concept -> related surface forms that may
// appear in the record. Lets a searched *idea* land on the right passage.
const THEME: Record<string, string[]> = {
  stress: ["stress", "stressed", "anxious", "nervous", "shaken", "shaking", "panic", "upset", "scared", "afraid", "rattled", "distraught", "blurry", "confused", "overwhelmed", "trembling"],
  brake: ["brake", "braking", "brakes", "stroke", "chamber", "abs", "pull", "pulls", "pulling", "slack"],
  lane: ["lane", "lanes", "drift", "drifted", "cross", "crossed", "swerve", "veer", "departure", "changed lanes"],
  speed: ["speed", "mph", "fast", "velocity", "ecm", "accelerat"],
  fatigue: ["fatigue", "tired", "sleep", "drowsy", "hours", "log", "rest", "apnea", "stop-bang"],
  impact: ["impact", "contact", "struck", "collision", "hit", "crash", "damage", "crush"],
  maintenance: ["maintenance", "dvir", "work order", "repair", "inspection", "monitor", "policy", "recheck"],
  distract: ["phone", "distract", "device", "text", "call", "attention"],
};
function ideaScore(query: string, hay: string): number {
  const h = hay.toLowerCase();
  const words = query.split(/[^a-z0-9]+/).filter(w => w.length > 2 && !["the", "and", "seems", "seem", "looks", "look", "idea", "very", "was", "were", "his", "her", "their", "that", "this", "with", "from", "into"].includes(w));
  let score = 0;
  // direct token hits
  for (const w of words) { if (h.includes(w)) score += 3; }
  // literal phrase hit (strong)
  if (query.length > 4 && h.includes(query)) score += 6;
  // thematic expansion: if the query evokes a theme, reward passages using any related form
  for (const w of words) {
    for (const forms of Object.values(THEME)) {
      if (forms.some(f => w.startsWith(f.slice(0, 4)) || f.startsWith(w.slice(0, 4)))) {
        if (forms.some(f => h.includes(f))) { score += 2; break; }
      }
    }
  }
  return score;
}

function ScanView({ fact, query }: { fact: any; query: string }) {
  const markRef = useRef<HTMLElement>(null);
  useEffect(() => { markRef.current?.scrollIntoView({ block: "center", behavior: "smooth" }); }, [fact]);
  const lines: string[] = fact.excerpt.split("\n");
  const hlParts = String(fact.highlight).split("\n").filter(Boolean);
  const ql = query.trim().toLowerCase();
  // terms to blue-highlight for a search: the literal phrase + each meaningful
  // query token + any thematic form that actually appears in this excerpt.
  const searchTerms: string[] = (() => {
    if (!ql) return [];
    const hay = lines.join("\n").toLowerCase();
    const toks = ql.split(/[^a-z0-9]+/).filter(w => w.length > 2);
    const set = new Set<string>();
    if (ql.length > 4 && hay.includes(ql)) set.add(ql);
    toks.forEach(w => { if (hay.includes(w)) set.add(w); });
    for (const w of toks) for (const forms of Object.values(THEME)) {
      if (forms.some(f => w.startsWith(f.slice(0, 4)) || f.startsWith(w.slice(0, 4))))
        forms.forEach(f => { if (hay.includes(f)) set.add(f); });
    }
    return [...set].sort((a, b) => b.length - a.length);
  })();

  let yellowSeen = false;
  const renderLine = (l: string) => {
    // yellow highlight (the fact's own key phrase) takes priority
    const yellow = hlParts.find(h => l.includes(h));
    if (yellow) { const idx = l.indexOf(yellow); const first = !yellowSeen; yellowSeen = true; return <>{l.slice(0, idx)}<mark ref={first ? (markRef as any) : undefined} className="bg-[#FFE785] rounded-sm px-0.5">{yellow}</mark>{l.slice(idx + yellow.length)}</>; }
    // otherwise blue highlight search terms
    if (searchTerms.length) {
      const low = l.toLowerCase();
      for (const term of searchTerms) { const idx = low.indexOf(term); if (idx >= 0) return <>{l.slice(0, idx)}<mark className="bg-[#CDE7FF] rounded-sm px-0.5">{l.slice(idx, idx + term.length)}</mark>{l.slice(idx + term.length)}</>; }
    }
    return l || " ";
  };

  return (
    <div className="scan border border-line rounded-md px-5 pt-4 pb-7 relative">
      <div className="font-mono text-[9px] tracking-wide text-ink-4 mb-3">{fact.doc} · {fact.bates} · {fact.page}</div>
      {lines.map((l, i) => (
        <div key={i} className="flex gap-3 py-[1.5px] font-mono text-[11px] leading-[1.7] text-[#2E3850]"><span className="text-ink-5 text-[9px] min-w-[18px] text-right pt-0.5 select-none">{i + 1}</span><span className="flex-1 whitespace-pre-wrap">{renderLine(l)}</span></div>
      ))}
      <div className="scanstamp absolute right-6 top-4 text-[8px] px-2 py-1 rounded-sm">CERTIFIED COPY</div>
    </div>
  );
}

export function Overlay({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/50 backdrop-blur-sm animate-vin" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      {children}
    </div>
  );
}
