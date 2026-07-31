"use client";
import { useEffect, useRef, useState } from "react";
import { UploadCloud, Check } from "lucide-react";
import { LIVE, api } from "@/lib/api";

const LOG: [string, string][] = [
  ["DOC01_CR3_CRASH_REPORT.pdf", "p.6 — measurement table P1–FR2 parsed · 11 anchor points"],
  ["DOC15_ELD_LOGS.pdf", "p.316 — FLAG unidentified driving 06:12–06:59 (47 min)"],
  ["DOC16_MAINTENANCE_FILE.pdf", "p.201 — DVIR: brake pull reported · disposition MONITOR"],
  ["DOC16_MAINTENANCE_FILE.pdf", "p.244 — DVIR #2 · recheck scheduled 03/28"],
  ["DOC16_MAINTENANCE_FILE.pdf", "p.287 — DVIR #3 · FLAG §5.4 trigger, no Level 2 WO found"],
  ["DOC16_MAINTENANCE_FILE.pdf", "p.412 — FLAG WO-8841 single-side long-stroke chamber"],
  ["DOC16_MAINTENANCE_FILE.pdf", "p.455 — intake log l.14 references DVIR 03/10 · NOT IN PRODUCTION"],
  ["DOC07_ECM_REPORT.pdf", "§3 — clock offset +00:02:14 · timestamps corrected"],
  ["DOC07_ECM_REPORT.pdf", "§4.2 — brake release 14:32:01→05 · cross-ref DEPO-RJ p.122"],
  ["DOC07_ECM_REPORT.pdf", "§5 — ABS 3B-114 ×5 · correlated to DVIR series"],
  ["DOC18_DISPATCH_MESSAGES.pdf", "p.334 — 12:31 message · linked to incentive structure §7"],
  ["DOC02_DEPO_JOHNSON.pdf", "p.97 — pull described · cross-ref WO-8841"],
  ["DOC03_DEPO_WU.pdf", "p.25 — drift/jerk sequence · matches asymmetric-brake signature"],
  ["DOC08_AUTOPSY.pdf", "§V — lateral injury vector · consistent with scene geometry"],
  ["DOC17_MEDICAL_RECORDS.pdf", "2,901 p. — timeline chain 15:55 → 06:14 verified"],
  ["DOC12_13_DQFILE.pdf", "§12.2 — STOP-BANG 4/8 · study not performed"],
  ["Cross-reference", "WO-8841 × Ex.34 p.12 × DVIR series → HYPOTHESIS C"],
];
const STAGE_LABELS = ["Extract", "Cross-reference", "Reconstruct", "Score"];

export function Ingestion({ onDone, onOpen }: { onDone: () => void; onOpen: (id?: string) => void }) {
  const [phase, setPhase] = useState<"drop" | "run" | "done">("drop");
  const fileInput = useRef<HTMLInputElement>(null);
  const [liveCaseId, setLiveCaseId] = useState<string | null>(null);
  const [liveMsg, setLiveMsg] = useState("");
  const [liveProgress, setLiveProgress] = useState(0);
  const [liveErr, setLiveErr] = useState<string | null>(null);

  // Live path: create case -> upload -> extract -> poll until ready.
  const runLive = async (files: FileList) => {
    setLiveErr(null); setPhase("run"); setLiveMsg("Creating case…");
    try {
      const name = files[0]?.name.replace(/\.[^.]+$/, "") || "New case";
      const c = await api.createCase(name);
      setLiveCaseId(c.id);
      setLiveMsg(`Uploading ${files.length} document(s)…`);
      await api.uploadDocuments(c.id, Array.from(files));
      setLiveMsg("Extracting facts…");
      await api.startExtraction(c.id);
      // poll
      for (let i = 0; i < 120; i++) {
        const s = await api.getCase(c.id);
        setLiveProgress(s.progress);
        setLiveMsg(`Extracting… ${s.progress}%`);
        if (s.status === "ready") { setPhase("done"); return; }
        if (s.status === "error") { setLiveErr(s.error || "extraction failed"); return; }
        await new Promise(r => setTimeout(r, 1200));
      }
      setLiveErr("timed out");
    } catch (e: any) {
      setLiveErr(e.message || "upload failed");
    }
  };
  const [pg, setPg] = useState(0), [fc, setFc] = useState(0), [xr, setXr] = useState(0), [fl, setFl] = useState(0);
  const [logIdx, setLogIdx] = useState(0), [stage, setStage] = useState(0);
  const [fast, setFast] = useState(false);
  const timer = useRef<any>();

  useEffect(() => {
    if (phase !== "run") return;
    const iv = setInterval(() => {
      setPg(p => {
        const n = Math.min(5714, p + Math.floor(Math.random() * 260 + 150));
        setFc(Math.floor(n / 5714 * 247));
        setXr(Math.floor(n / 5714 * 1893));
        setFl(Math.floor(n / 5714 * 12));
        setStage(n > 4900 ? 3 : n > 3400 ? 2 : n > 1600 ? 1 : 0);
        return n;
      });
      setLogIdx(i => Math.min(LOG.length, i + 1));
    }, fast ? 85 : 330);
    timer.current = iv;
    return () => clearInterval(iv);
  }, [phase, fast]);

  useEffect(() => {
    if (phase === "run" && pg >= 5714 && logIdx >= LOG.length) {
      clearInterval(timer.current);
      setTimeout(() => setPhase("done"), 500);
    }
  }, [pg, logIdx, phase]);

  const shown = LOG.slice(Math.max(0, logIdx - 10), logIdx);

  return (
    <div className="max-w-[720px] mx-auto p-[46px_26px]">
      {phase === "drop" && (
        <div className="animate-vin">
          <h1 className="text-[19px] font-semibold tracking-tightish text-center">New case</h1>
          <p className="text-ink-3 text-[12.5px] text-center mb-6">From raw case file to reconstructed scene.</p>
          <input ref={fileInput} type="file" multiple className="hidden"
            accept=".pdf,.txt,.md,.csv,.png,.jpg,.jpeg,.docx"
            onChange={e => { if (e.target.files?.length) runLive(e.target.files); }} />
          <button onClick={() => (LIVE ? fileInput.current?.click() : setPhase("run"))}
            className="w-full border-[1.5px] border-dashed border-ink-5 rounded-2xl p-[54px_30px] text-center hover:border-sig hover:bg-sig-bg transition-all">
            <UploadCloud size={26} className="mx-auto text-ink" strokeWidth={1.6} />
            <div className="text-[15px] font-semibold mt-2.5">Drop the case file</div>
            <div className="text-ink-3 text-[12px] mt-1">{LIVE ? "PDF · scans · transcripts · native files. Select one or more to begin." : "PDF · scans · transcripts · native files. Demo loads Martinez v. Apex — 21 files, 5,714 pages."}</div>
          </button>
        </div>
      )}

      {phase === "run" && LIVE && (
        <div className="animate-vin text-center pt-[40px]">
          <div className="w-10 h-10 border-[3px] border-line border-t-sig rounded-full animate-spin mx-auto mb-5" />
          <div className="text-[16px] font-semibold tracking-tightish">{liveMsg || "Processing…"}</div>
          {liveProgress > 0 && (
            <div className="max-w-[320px] mx-auto mt-4 h-1.5 bg-line rounded-full overflow-hidden">
              <div className="h-full bg-sig transition-all" style={{ width: `${liveProgress}%` }} />
            </div>
          )}
          {liveErr && <p className="text-bad text-[12px] mt-4">{liveErr}</p>}
        </div>
      )}

      {phase === "run" && !LIVE && (
        <div className="animate-vin">
          <div className="text-center mb-5">
            <div className="text-[17px] font-semibold tracking-tightish">Reading Martinez v. Apex Freight Lines</div>
            <div className="font-mono text-[10.5px] text-ink-3 mt-1.5">{logIdx < LOG.length ? "Reading " + LOG[logIdx][0] : "Finalizing…"}</div>
          </div>
          <div className="grid grid-cols-4 gap-2.5 mb-3.5">
            <Ctr v={pg} l="Pages read" /><Ctr v={fc} l="Facts extracted" /><Ctr v={xr} l="Cross-references" /><Ctr v={fl} l="Flags" />
          </div>
          <div className="flex gap-1.5 mb-3">
            {STAGE_LABELS.map((s, i) => (
              <div key={i} className={"flex-1 p-[9px_11px] rounded-[9px] bg-card border flex items-center gap-2 text-[11.5px] font-medium " + (i < stage ? "border-line text-ink" : i === stage ? "border-sig text-ink" : "border-line text-ink-3")}>
                <span className={"w-[7px] h-[7px] rounded-full " + (i < stage ? "bg-ok" : i === stage ? "bg-sig animate-pulse" : "bg-line")} />{s}
              </div>
            ))}
          </div>
          <div className="bg-ink rounded-xl p-[13px_15px] h-[216px] overflow-hidden relative">
            <div className="absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-ink to-transparent z-10" />
            {shown.map(([f, x], i) => (
              <div key={i} className="font-mono text-[10px] leading-[1.95] whitespace-nowrap overflow-hidden text-ellipsis text-[#8E99B8]">
                <b className="text-[#EDEFF4] font-medium">{f}</b> — {x.split(/(FLAG|NOT IN PRODUCTION|HYPOTHESIS C)/).map((part, j) => ["FLAG", "NOT IN PRODUCTION", "HYPOTHESIS C"].includes(part) ? <span key={j} className="text-[#8FA2FF]">{part}</span> : part)}
              </div>
            ))}
          </div>
          <div className="flex justify-center gap-2.5 mt-3.5">
            <button onClick={() => setFast(f => !f)} className={"font-mono text-[10px] rounded-full px-2.5 py-1 border " + (fast ? "bg-ink text-white border-ink" : "border-line text-ink-3")}>SPEED ×4</button>
            <button onClick={() => { clearInterval(timer.current); setPg(5714); setFc(247); setXr(1893); setFl(12); setStage(3); setPhase("done"); }} className="font-mono text-[10px] rounded-full px-2.5 py-1 border border-line text-ink-3">SKIP</button>
          </div>
        </div>
      )}

      {phase === "done" && (
        <div className="text-center pt-[34px] pb-2 animate-vin">
          <div className="w-[52px] h-[52px] rounded-full bg-ok text-white inline-flex items-center justify-center"><Check size={24} strokeWidth={2.5} /></div>
          <div className="text-[20px] font-semibold tracking-tightish mt-3.5 mb-1.5">Case ready</div>
          <div className="text-ink-3 text-[12.5px] mb-5 num">5,714 pages · 247 facts · 8 contradictions · 4 hypotheses</div>
          <button onClick={() => onOpen(liveCaseId ?? undefined)} className="text-[13.5px] font-semibold px-6 py-2.5 rounded-lg bg-sig text-white hover:bg-sig-2 transition-colors">Open case →</button>
        </div>
      )}
    </div>
  );
}

function Ctr({ v, l }: { v: number; l: string }) {
  return (
    <div className="bg-card border border-line rounded-xl p-3.5 text-center shadow-s1">
      <div className="text-[23px] font-semibold tracking-display num">{v.toLocaleString("en-US")}</div>
      <div className="font-mono text-[8.5px] tracking-[.1em] uppercase text-ink-3 mt-0.5">{l}</div>
    </div>
  );
}
