"use client";
import { useState, useRef } from "react";
import { Overlay } from "./Findings";
import { useStore } from "@/lib/store";
import { useCaseData } from "@/lib/caseData";
import { LIVE, api } from "@/lib/api";
import { HYPOTHESES, CONTRADICTIONS } from "@/lib/data";
import { FACTS } from "@/lib/facts";
import { ImagePlus, X, Check } from "lucide-react";

export function Reveal({ onClose, onNav }: { onClose: () => void; onNav: (v: string) => void }) {
  return (
    <Overlay onClose={onClose}>
      <div className="bg-paper rounded-[20px] max-w-[840px] w-[92%] p-[30px_34px] shadow-s3 max-h-[88vh] overflow-auto">
        <h2 className="text-[17.5px] font-semibold tracking-tightish">Hypothesis C — the three documents establishing the mechanism</h2>
        <p className="text-ink-3 text-[12.5px] mt-1.5 mb-5">Cross-referenced from 5,714 pages. Apex's corporate representative confirmed no prior connection had been made (30(b)(6), p.128).</p>
        <div className="grid grid-cols-3 gap-3">
          <RDoc w="Jan 19, 2024 · APX-MNT-0412" t="Work order WO-8841">INSTALLED TYPE 24 <mark className="bg-[#FFF0A0]">LONG-STROKE</mark>, PART GC-2447-LS.<br />[Left side remained <mark className="bg-[#FFF0A0]">standard-stroke</mark> — mismatched steer axle]</RDoc>
          <RDoc w="Apex brake training · Ex.34 p.12" t="Training material">"Replace chambers in axle pairs. <mark className="bg-[#FFF0A0]">Mixed stroke types on an axle can produce uneven brake force and pull.</mark>"</RDoc>
          <RDoc w="Feb 3 · Feb 17 · Mar 3, 2025" t="Three written reports">"Truck <mark className="bg-[#FFF0A0]">pulls right</mark>… 3rd report." Disposition: <mark className="bg-[#FFF0A0]">MONITOR</mark>. Policy §5.4 required a Level 2 work order — none opened.</RDoc>
        </div>
        <div className="h-[58px] relative -my-0.5">
          <svg viewBox="0 0 800 58" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
            <path d="M133 0 C133 42 400 16 400 56" fill="none" stroke="#2B48FF" strokeWidth={1.5} strokeDasharray="200" strokeDashoffset="200" style={{ animation: "dash .9s .25s cubic-bezier(.4,0,.2,1) forwards" }} />
            <path d="M400 0 C400 36 400 36 400 56" fill="none" stroke="#2B48FF" strokeWidth={1.5} strokeDasharray="200" strokeDashoffset="200" style={{ animation: "dash .9s .4s cubic-bezier(.4,0,.2,1) forwards" }} />
            <path d="M666 0 C666 42 400 16 400 56" fill="none" stroke="#2B48FF" strokeWidth={1.5} strokeDasharray="200" strokeDashoffset="200" style={{ animation: "dash .9s .55s cubic-bezier(.4,0,.2,1) forwards" }} />
          </svg>
          <style>{`@keyframes dash{to{stroke-dashoffset:0}}`}</style>
        </div>
        <div className="bg-ink text-paper rounded-[14px] p-[16px_20px] text-center text-[13.5px] leading-normal">
          14:32:00 — braking, <b className="text-white">pull right</b>, overcorrection left into the adjacent lane.<br />Mechanism described in the carrier's own training material; reported in writing three times; not repaired.
          <span className="block font-mono num text-[11px] text-[#9FB0FF] mt-2">COMPATIBILITY 84% · ESTIMATED EXPOSURE $5–15M INCL. GROSS-NEGLIGENCE PATH · CR-3 THEORY: $0 (51% BAR)</span>
        </div>
        <div className="text-center mt-4"><button onClick={() => { onClose(); onNav("hypotheses"); }} className="text-[13px] font-semibold px-5 py-2 rounded-lg bg-sig text-white hover:bg-sig-2">Full scoring →</button></div>
      </div>
    </Overlay>
  );
}
function RDoc({ w, t, children }: { w: string; t: string; children: React.ReactNode }) {
  return (
    <div className="bg-card border border-line rounded-xl p-[13px_14px] shadow-s1">
      <div className="font-mono text-[8.5px] tracking-[.08em] uppercase text-ink-3">{w}</div>
      <div className="font-semibold text-[12.5px] my-[5px_0_7px] leading-snug">{t}</div>
      <div className="font-mono text-[10px] leading-relaxed text-ink-2 bg-paper rounded-lg p-[8px_10px]">{children}</div>
    </div>
  );
}

const REPORT_PAGES = [
  { kind: "cover" },
  { kind: "section", n: "1 · EXECUTIVE SUMMARY", body: "On January 19, 2024, the right-front service brake chamber of Unit 4417 was replaced with a long-stroke type while the left remained standard-stroke (WO-8841, APX-MNT-0412) — a configuration the carrier's training material states \"can produce uneven brake force and pull\" (Ex.34 p.12). The condition was reported in writing on Feb 3, Feb 17 and Mar 3, 2025; maintenance policy §5.4 required a Level 2 diagnostic order at the third report; none was opened. ECM data for March 17 shows braking, a four-second release, and late full application; scene evidence shows the tractor's yaw marks beginning in lane 3 and crossing into lane 2 before first contact. The injury vector on autopsy is left-lateral, not frontal, consistent with the reconstructed sequence." },
  { kind: "section", n: "2 · FACT TIMELINE (EXCERPT)", body: "247 facts were extracted and source-linked. Representative anchors: WO-8841 chamber replacement (APX-MNT-0412); driver reports of brake pull (APX-MNT-0201/0244/0287); ABS right-front lock-tendency code 3B-114 recorded on five occasions (LSVF-0021); ECM clock offset +00:02:14 applied to align records; four-second brake release 14:32:01–05 (LSVF-0013); first-contact damage pairing FR→LB (DPS-CR3-0006)." },
  { kind: "section", n: "3 · SCENE RECONSTRUCTION", body: "Vehicle positions were derived from the CR-3 measurement table (stations P1 through FR2) and speeds from the ECM 1 Hz record after clock correction. The tractor's yaw marks originate in lane 3 at station +1,267 and track left across the lane line, reaching a maximum 4-foot encroachment into lane 2 before first contact at approximately +1,438. This geometry is inconsistent with an Accord lane change and consistent with a tractor entering the adjacent lane." },
  { kind: "section", n: "4 · CONTRADICTION ANALYSIS", body: "Three contradictions remain open (lane-change origin; distance estimate variance within one account; braking account vs. ECM record). Five were resolved on the record, including the sun-glare affirmative defense (contradicted by stipulated solar data and both drivers) and the road-surface question (no conflict on full reading; NOAA station data concurs)." },
  { kind: "section", n: "5 · HYPOTHESES", body: "Hypothesis C (brake-defect sequence) shows the highest compatibility with the fact set at 84%, with an available gross-negligence path. Hypothesis B (fatigue/inattention without mechanical cause) at 61%. Hypothesis A (unsafe lane change by the Accord, per CR-3 factor 19) at 22%; the coding relies on driver and partial-witness statements not supported by the report's own measurements. Hypothesis D at 9%." },
];

export function Report({ onClose }: { onClose: () => void }) {
  const { notes, images, addImage, removeImage } = useStore();
  const { activeCaseId, readonly } = useCaseData();
  const [step, setStep] = useState<"config" | "preview">("config");
  const fileRef = useRef<HTMLInputElement>(null);

  // section toggles
  const [inc, setInc] = useState({ summary: true, timeline: true, scene: true, contradictions: true, hypotheses: true, methodology: true, notes: true, exhibits: true });
  const toggle = (k: keyof typeof inc) => setInc(v => ({ ...v, [k]: !v[k] }));
  // granular selection
  const [hypSel, setHypSel] = useState<string[]>(HYPOTHESES.filter(h => h.pct >= 20).map(h => h.key));
  const [conSel, setConSel] = useState<string[]>(CONTRADICTIONS.map(c => c.id));
  const tHyp = (k: string) => setHypSel(v => v.includes(k) ? v.filter(x => x !== k) : [...v, k]);
  const tCon = (k: string) => setConSel(v => v.includes(k) ? v.filter(x => x !== k) : [...v, k]);

  const onFiles = (files: FileList | null) => {
    if (!files) return;
    Array.from(files).forEach(f => { const r = new FileReader(); r.onload = () => { const cap = window.prompt("Caption / annotation for this exhibit:", f.name.replace(/\.[^.]+$/, "")); addImage(String(r.result), cap ?? f.name); }; r.readAsDataURL(f); });
  };

  const cats = ["Timeline", "Reconstruction", "Hypotheses", "Contradictions", "Missing", "Documents"] as const;
  const grouped = cats.map(c => ({ c, items: notes.filter(n => n.category === c) })).filter(g => g.items.length);

  if (step === "config") {
    return (
      <Overlay onClose={onClose}>
        <div className="bg-paper rounded-[18px] max-w-[720px] w-[94%] max-h-[88vh] overflow-auto p-[24px_26px] shadow-s3">
          <div className="flex justify-between items-start mb-1">
            <div><div className="font-semibold text-[16px] tracking-tightish">Build the report</div><div className="text-ink-3 text-[12.5px] mt-0.5">Choose what to include, add exhibits, then preview before export.</div></div>
            <button onClick={onClose} className="text-ink-4 hover:text-ink text-[16px] px-1.5">✕</button>
          </div>

          <SecTitle>Sections</SecTitle>
          <div className="grid grid-cols-2 gap-2">
            <Toggle on={inc.summary} onClick={() => toggle("summary")} label="Executive summary" />
            <Toggle on={inc.timeline} onClick={() => toggle("timeline")} label="Fact timeline (sourced)" />
            <Toggle on={inc.scene} onClick={() => toggle("scene")} label="Scene reconstruction" />
            <Toggle on={inc.contradictions} onClick={() => toggle("contradictions")} label="Contradiction analysis" />
            <Toggle on={inc.hypotheses} onClick={() => toggle("hypotheses")} label="Hypotheses & compatibility" />
            <Toggle on={inc.methodology} onClick={() => toggle("methodology")} label="Methodology & source index" />
            <Toggle on={inc.notes} onClick={() => toggle("notes")} label={`Attorney notes (${notes.length})`} />
            <Toggle on={inc.exhibits} onClick={() => toggle("exhibits")} label={`Reconstruction exhibits (${images.length})`} />
          </div>

          {inc.hypotheses && (
            <>
              <SecTitle>Hypotheses to include <span className="text-ink-4 font-normal normal-case">· {hypSel.length} of {HYPOTHESES.length}</span></SecTitle>
              <div className="flex flex-wrap gap-1.5">
                {HYPOTHESES.map(h => <Pill key={h.key} on={hypSel.includes(h.key)} onClick={() => tHyp(h.key)} label={`${h.key} · ${h.pct}%`} />)}
              </div>
            </>
          )}
          {inc.contradictions && (
            <>
              <SecTitle>Contradictions to include <span className="text-ink-4 font-normal normal-case">· {conSel.length} of {CONTRADICTIONS.length}</span></SecTitle>
              <div className="flex flex-wrap gap-1.5">
                {CONTRADICTIONS.map(c => <Pill key={c.id} on={conSel.includes(c.id)} onClick={() => tCon(c.id)} label={`${c.id} ${c.open ? "· open" : "· resolved"}`} />)}
              </div>
            </>
          )}

          <SecTitle>Exhibits — images</SecTitle>
          <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={e => onFiles(e.target.files)} />
          <div className="flex flex-wrap gap-2 items-center">
            <button onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1.5 text-[12px] font-semibold px-3 py-2 rounded-lg border border-line bg-card hover:border-sig hover:text-sig"><ImagePlus size={14} /> Add image (2D / 3D screenshot)</button>
            {images.map(im => (
              <div key={im.id} className="relative group">
                <img src={im.dataUrl} alt={im.caption} className="w-16 h-12 object-cover rounded-md border border-line" />
                <button onClick={() => removeImage(im.id)} className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-ink text-white flex items-center justify-center opacity-0 group-hover:opacity-100"><X size={9} /></button>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 mt-5 pt-4 border-t border-line">
            <button onClick={onClose} className="text-[12.5px] px-4 py-2 text-ink-3">Cancel</button>
            <button onClick={() => setStep("preview")} className="text-[12.5px] font-semibold px-4 py-2 rounded-lg bg-ink text-white hover:bg-ink/90">Preview report →</button>
          </div>
        </div>
      </Overlay>
    );
  }

  // ---- PREVIEW ----
  const hyps = HYPOTHESES.filter(h => hypSel.includes(h.key));
  const cons = CONTRADICTIONS.filter(c => conSel.includes(c.id));
  const secs: { n: string; body: React.ReactNode }[] = [];
  if (inc.summary) secs.push({ n: "1 · EXECUTIVE SUMMARY", body: "On January 19, 2024, the right-front service brake chamber of Unit 4417 was replaced with a long-stroke type while the left remained standard-stroke (WO-8841, APX-MNT-0412) — a configuration the carrier's own training material states \"can produce uneven brake force and pull\" (Ex.34 p.12). The condition was reported in writing on Feb 3, Feb 17 and Mar 3, 2025; maintenance policy §5.4 required a Level 2 diagnostic order at the third report and none was opened. ECM data for March 17 shows braking, a four-second release, and late full application; scene evidence shows the tractor's yaw marks beginning in lane 3 and crossing into lane 2 before first contact. The autopsy injury vector is left-lateral, not frontal — consistent with the reconstructed sequence and not with a frontal lane-change collision. The strongest reading of the record supports a gross-negligence theory; the police report's contributing-factor finding against Mr. Martinez is not supported by the report's own measurements." });
  if (inc.timeline) secs.push({ n: "2 · FACT TIMELINE (SOURCED EXCERPT)", body: <>{FACTS.slice(0, 10).map((f, i) => <div key={i} className="mb-1.5 pl-3 border-l-2 border-line-2"><span className="font-mono text-[9px] text-ink-3">{f.time} · {f.bates}</span><div className="text-[11px] leading-snug">{f.text}</div></div>)}<div className="text-[11px] text-ink-3 mt-2">247 facts extracted and source-linked; excerpt shown. Full index in §{inc.methodology ? "6" : "5"}.</div></> });
  if (inc.scene) secs.push({ n: "3 · SCENE RECONSTRUCTION & GEOMETRY", body: "Vehicle positions were derived from the CR-3 measurement table (stations P1 through FR2); speeds from the ECM 1 Hz record after a +00:02:14 clock correction. The tractor's yaw marks originate in lane 3 near station +1,267 ft and track left across the lane line, reaching a maximum ~4-foot encroachment into lane 2 before first contact. First contact is the tractor's left flank against the Accord's right-rear quarter; the vehicle then rotates to its documented rest position. This geometry is inconsistent with an Accord lane change and consistent with a tractor entering the adjacent lane under an uneven-braking pull. Every position in the 2D and 3D reconstruction is derived from a measured document value — no motion is inferred beyond the cited measurements." });
  if (inc.contradictions && cons.length) secs.push({ n: "4 · CONTRADICTION ANALYSIS", body: <>{cons.map(c => <div key={c.id} className="mb-2"><b className="text-[11.5px]">{c.id} — {c.title}</b> <span className={"font-mono text-[8px] uppercase px-1.5 py-0.5 rounded-full " + (c.open ? "bg-bad-bg text-bad" : "bg-line-2 text-ink-3")}>{c.open ? "open" : "resolved"}</span><div className="text-[11px] text-ink-2 mt-0.5">{c.a[0]}: {c.a[1]} — vs — {c.b[0]}: {c.b[1]}{c.resolution ? ` · Resolution: ${c.resolution}` : ""}</div></div>)}</> });
  if (inc.hypotheses && hyps.length) secs.push({ n: `${inc.contradictions ? "5" : "4"} · HYPOTHESES & COMPATIBILITY`, body: <>{hyps.sort((a, b) => b.pct - a.pct).map(h => <div key={h.key} className="mb-2"><div className="flex justify-between"><b className="text-[11.5px]">{h.key} — {h.title}</b><span className="font-mono text-[11px] font-semibold">{h.pct}%</span></div><div className="text-[11px] text-ink-2 mt-0.5">{h.value}. {h.note}</div></div>)}</> });
  if (inc.methodology) secs.push({ n: `${secs.length + 1} · METHODOLOGY & SOURCE INDEX`, body: "Facts were extracted from the 5,714-page production and linked to their Bates-stamped source pages; each is classified as documented, inference, or disputed, with a confidence score and an audit trail (extractor version, source-verification status). Reconstruction geometry is deterministic: positions and speeds map one-to-one to CR-3 measured stations and ECM samples, with clock correction applied. No generative video is used; every frame is traceable to a document. This report is attorney work product, privileged and confidential." });

  return (
    <Overlay onClose={onClose}>
      <div className="bg-paper rounded-[18px] max-w-[680px] w-[92%] max-h-[88vh] overflow-auto p-[24px_26px] shadow-s3" id="twelve-report">
        <div className="flex justify-between items-center mb-3.5 no-print">
          <div><div className="font-semibold text-[15px] tracking-tightish">Report preview</div><div className="text-ink-3 text-[12.5px]">Attorney work product · {secs.length + (inc.notes && grouped.length ? 1 : 0) + (inc.exhibits && images.length ? 1 : 0) + 1} pages</div></div>
          <div className="flex gap-2">
            <button onClick={() => setStep("config")} className="text-[12.5px] font-semibold px-3 py-2 rounded-lg border border-line bg-card hover:border-ink-4">← Edit</button>
            <button onClick={async () => {
              if (LIVE && activeCaseId && !readonly) {
                try {
                  const blob = await api.reportPdf(activeCaseId);
                  const url = URL.createObjectURL(blob); const a = document.createElement("a");
                  a.href = url; a.download = `twelve-${activeCaseId.slice(0,8)}.pdf`; a.click();
                  URL.revokeObjectURL(url); return;
                } catch { window.print(); return; }
              }
              window.print();
            }} className="text-[12.5px] font-semibold px-4 py-2 rounded-lg bg-ink text-white hover:bg-ink/90">Download PDF</button>
          </div>
        </div>

        {/* cover */}
        <div className="bg-white border border-line rounded-md p-[24px_28px] mb-3 shadow-s1">
          <div className="font-mono text-[9.5px] text-ink-3 mb-4">TWELVE · CASE RECONSTRUCTION · PRIVILEGED &amp; CONFIDENTIAL</div>
          <h1 className="text-[16px] tracking-tightish mb-1 font-semibold">Martinez v. Apex Freight Lines</h1>
          <div className="font-mono num text-[9.5px] text-ink-3">DC-25-04471 · Prepared for Hale &amp; Rocha LLP · 5,714 pages analyzed · 247 sourced facts</div>
          <hr className="border-line-2 my-3" />
          <div className="text-[11.5px] leading-[2.1]">
            {secs.map((s, j) => <div key={j}>{s.n}<span className="font-mono num float-right">p.{j + 2}</span></div>)}
            {inc.notes && grouped.length > 0 && <div>APPENDIX A · ATTORNEY NOTES<span className="font-mono num float-right">p.{secs.length + 2}</span></div>}
            {inc.exhibits && images.length > 0 && <div>APPENDIX B · RECONSTRUCTION EXHIBITS<span className="font-mono num float-right">p.{secs.length + 2 + (inc.notes && grouped.length ? 1 : 0)}</span></div>}
          </div>
        </div>

        {secs.map((s, i) => (
          <div key={i} className="bg-white border border-line rounded-md p-[24px_28px] mb-3 shadow-s1">
            <div className="font-mono text-[9.5px] text-ink-3">{s.n}</div><hr className="border-line-2 my-3" />
            <div className="text-[11.5px] leading-[1.7] text-ink-2">{s.body}</div>
          </div>
        ))}

        {inc.notes && grouped.length > 0 && (
          <div className="bg-white border border-line rounded-md p-[24px_28px] mb-3 shadow-s1">
            <div className="font-mono text-[9.5px] text-ink-3">APPENDIX A · ATTORNEY NOTES</div><hr className="border-line-2 my-3" />
            {grouped.map(g => (
              <div key={g.c} className="mb-4">
                <div className="font-mono text-[9px] uppercase tracking-[.12em] text-sig mb-1.5">{g.c}</div>
                {g.items.map(n => (
                  <div key={n.id} className="mb-2 pl-3 border-l-2 border-line-2">
                    <div className="text-[11.5px] leading-[1.6] text-ink-2">{n.text}</div>
                    <div className="font-mono text-[9px] text-ink-4 mt-0.5">on {n.refLabel}</div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}

        {inc.exhibits && images.length > 0 && (
          <div className="bg-white border border-line rounded-md p-[24px_28px] mb-3 shadow-s1">
            <div className="font-mono text-[9.5px] text-ink-3">APPENDIX B · RECONSTRUCTION EXHIBITS</div><hr className="border-line-2 my-3" />
            <div className="grid grid-cols-2 gap-3">
              {images.map((im, k) => (
                <figure key={im.id} className="border border-line rounded-lg overflow-hidden">
                  <img src={im.dataUrl} alt={im.caption} className="w-full block" />
                  <figcaption className="text-[10px] text-ink-2 p-2 leading-snug"><b className="font-mono text-ink-4">Ex. {k + 1}.</b> {im.caption}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        )}
      </div>
    </Overlay>
  );
}

function SecTitle({ children }: { children: React.ReactNode }) {
  return <div className="font-mono text-[9px] uppercase tracking-[.12em] text-ink-3 mt-4 mb-2 font-semibold">{children}</div>;
}
function Toggle({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button onClick={onClick} className={"flex items-center gap-2 text-[12px] px-3 py-2 rounded-lg border text-left transition-colors " + (on ? "border-sig bg-sig-bg" : "border-line bg-card hover:border-ink-4")}>
      <span className={"w-4 h-4 rounded flex items-center justify-center flex-shrink-0 " + (on ? "bg-sig text-white" : "border border-line")}>{on && <Check size={11} />}</span>
      {label}
    </button>
  );
}
function Pill({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return <button onClick={onClick} className={"text-[10.5px] font-mono rounded-full px-2.5 py-1 border transition-colors " + (on ? "bg-sig text-white border-sig" : "border-line bg-card text-ink-3 hover:border-ink-4")}>{label}</button>;
}
