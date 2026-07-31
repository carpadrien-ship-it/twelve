"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FileDown, Search } from "lucide-react";
import { CASE } from "@/lib/ui";
import { FACTS } from "@/lib/facts";
import { Fact } from "@/lib/types";
import { Counter } from "@/components/Counter";
import { Sidebar } from "@/components/Sidebar";
import { Overview } from "@/components/Overview";
import { Timeline } from "@/components/Timeline";
import { Scene } from "@/components/Scene";
import { Hypotheses, Contradictions, Missing, Documents, DocViewer } from "@/components/Findings";
import { SourceDrawer } from "@/components/SourceDrawer";
import { FullDoc } from "@/components/FullDoc";
import { Ingestion } from "@/components/Ingestion";
import { Paywall } from "@/components/Paywall";
import { Security } from "@/components/Security";
import { Reveal, Report } from "@/components/Overlays";
import { CommandPalette } from "@/components/CommandPalette";
import { Reconstruction3D } from "@/components/Reconstruction3D";
import { Login } from "@/components/Login";
import { StoreProvider } from "@/lib/store";
import { CaseDataProvider, useCaseData } from "@/lib/caseData";
import { api, CaseOut, setToken } from "@/lib/api";
import { Profile } from "@/components/Profile";
import { ROI, USER } from "@/lib/ui";
import { LogOut, User as UserIcon } from "lucide-react";

type Screen = "cases" | "newcase" | "case" | "profile";
const CASE_VIEWS = ["overview", "timeline", "scene", "contradictions", "hypotheses", "missing", "documents"];
const ORDER = CASE_VIEWS;

function AppInner() {
  const [authed, setAuthed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [screen, setScreen] = useState<Screen>("cases");
  const [view, setView] = useState("overview");
  const [dir, setDir] = useState(1);
  const [selFact, setSelFact] = useState<Fact | null>(null);
  const [docView, setDocView] = useState<number | null>(null);
  const [docFocus, setDocFocus] = useState<string | undefined>(undefined);
  const [fullDoc, setFullDoc] = useState<{ id: number; bates?: string } | null>(null);
  const [reveal, setReveal] = useState(false);
  const [report, setReport] = useState(false);
  const [recon3d, setRecon3d] = useState(true);
  const [jump3d, setJump3d] = useState<number | undefined>(undefined); // default to 3D — the product centerpiece
  const sceneJump = useRef<(t: number) => void>();

  const nav = useCallback((v: string) => {
    if (CASE_VIEWS.includes(v)) {
      setScreen("case");
      setDir(ORDER.indexOf(v) >= ORDER.indexOf(view) ? 1 : -1);
      setView(v);
      setSelFact(null);
    }
  }, [view]);

  const openFactByBates = useCallback((bates: string) => {
    const f = FACTS.find(x => x.bates === bates);
    if (f) { nav("timeline"); setTimeout(() => setSelFact(f), 80); }
  }, [nav]);
  const openFactById = useCallback((id: string) => {
    const f = FACTS.find(x => x.id === id);
    if (f) { nav("timeline"); setTimeout(() => setSelFact(f), 80); }
  }, [nav]);

  // keyboard
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT") return;
      if (e.key === "Escape") { setSelFact(null); setDocView(null); setReveal(false); setReport(false); }
      if (screen === "case" && view === "timeline" && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
        e.preventDefault();
        const i = selFact ? FACTS.findIndex(f => f.id === selFact.id) : -1;
        const ni = e.key === "ArrowRight" ? Math.min(FACTS.length - 1, i + 1) : Math.max(0, i - 1);
        setSelFact(FACTS[ni]);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [screen, view, selFact]);

  const { loadCase, loadSample, locked, activeCaseId, readonly, reset: resetCase } = useCaseData();
  const [showSecurity, setShowSecurity] = useState(false);
  const inCase = screen === "case";

  // OAuth round-trip: the Google callback bounces back here with ?token=<jwt>.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const t = new URLSearchParams(window.location.search).get("token");
    if (t) {
      setToken(t);
      setAuthed(true);
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  if (!authed) return <><Login onLogin={() => setAuthed(true)} onSample={() => { loadSample(); setAuthed(true); nav("overview"); }} onSecurity={() => setShowSecurity(true)} />{showSecurity && <Security onClose={() => setShowSecurity(false)} />}</>;

  return (
    <div className="flex h-screen">
      {inCase && <Sidebar view={view} onNav={nav} onCases={() => setScreen("cases")} />}
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        {/* topbar */}
        <div className="h-[52px] border-b border-line flex items-center gap-3 px-5 flex-shrink-0">
          {!inCase && (
            <div className="flex items-center gap-2 font-semibold text-[14px] tracking-tightish">
              <svg width="21" height="18" viewBox="0 0 46 40"><rect width="16" height="40" rx="2.5" fill="#0A1633" /><rect x="22" width="24" height="17" rx="2.5" fill="#0A1633" /><rect x="22" y="23" width="24" height="17" rx="2.5" fill="#0A1633" /></svg>twelve
            </div>
          )}
          <span className="text-[12.5px] text-ink-3">
            {screen === "profile" ? <><a onClick={() => setScreen("cases")} className="cursor-pointer hover:text-ink">Cases</a> / <b className="text-ink">Profile</b></>
              : screen === "cases" ? <b className="text-ink">Cases</b>
              : screen === "newcase" ? <><a onClick={() => setScreen("cases")} className="cursor-pointer hover:text-ink">Cases</a> / <b className="text-ink">New case</b></>
              : <><a onClick={() => setScreen("cases")} className="cursor-pointer hover:text-ink">Cases</a> / <a onClick={() => nav("overview")} className="cursor-pointer hover:text-ink">Martinez v. Apex</a> / <b className="text-ink">{labelFor(view)}</b></>}
          </span>
          
          <div className="flex-1" />
          <button onClick={() => { const e = new KeyboardEvent("keydown", { key: "k", metaKey: true }); window.dispatchEvent(e); }} className="hidden sm:flex items-center gap-2 text-[12px] text-ink-3 border border-line rounded-lg px-3 py-1.5 hover:border-ink-4">
            <Search size={13} strokeWidth={1.75} /> Search <kbd className="font-mono text-[9px] border border-line rounded px-1">⌘K</kbd>
          </button>
          {inCase && readonly && <span className="text-[11px] font-mono px-2.5 py-1 rounded-full bg-warn-bg text-warn border border-warn/30">SAMPLE · read-only</span>}
          {inCase && <button onClick={() => setReport(true)} className="text-[12.5px] font-semibold px-4 py-1.5 rounded-lg bg-card border border-line hover:border-ink-4 flex items-center gap-1.5"><FileDown size={13} strokeWidth={1.75} /> Export</button>}
          <div className="relative">
            <button onClick={() => setMenuOpen(o => !o)} className="w-8 h-8 rounded-full bg-ink text-white flex items-center justify-center text-[11px] font-semibold hover:ring-2 hover:ring-sig-bg">{USER.initials}</button>
            {menuOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setMenuOpen(false)} />
                <div className="absolute right-0 top-10 z-40 w-56 bg-card border border-line rounded-xl shadow-s3 p-1.5 animate-vin">
                  <div className="px-3 py-2 border-b border-line-2 mb-1">
                    <div className="text-[13px] font-semibold">{USER.name}</div>
                    <div className="text-ink-3 text-[11px]">{USER.email}</div>
                  </div>
                  <button onClick={() => { setScreen("profile"); setMenuOpen(false); }} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] hover:bg-paper text-left"><UserIcon size={14} strokeWidth={1.75} className="text-ink-4" />Profile & usage</button>
                  <button onClick={() => { setAuthed(false); setMenuOpen(false); setScreen("cases"); }} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] hover:bg-paper text-left text-bad"><LogOut size={14} strokeWidth={1.75} />Sign out</button>
                </div>
              </>
            )}
          </div>
        </div>

        <div className={"flex-1 relative " + (view === "timeline" ? "overflow-hidden" : "overflow-auto")}>
          {screen === "cases" && <Cases onOpen={(id?: string) => { if (id) loadCase(id); nav("overview"); }} onNew={() => setScreen("newcase")} />}
          {screen === "profile" && <Profile />}
          {screen === "newcase" && <Ingestion onDone={() => {}} onOpen={(id?: string) => { if (id) loadCase(id); nav("overview"); }} />}
          {screen === "case" && locked && activeCaseId && (
            <Paywall caseId={activeCaseId} onUnlocked={() => loadCase(activeCaseId)} onCancel={() => { resetCase(); setScreen("cases"); }} />
          )}
          {screen === "case" && !locked && (
            <AnimatePresence mode="wait" custom={dir}>
              <motion.div key={view} custom={dir}
                initial={{ opacity: 0, x: dir * 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * -16 }}
                transition={{ duration: .2, ease: "easeOut" }}
                className={view === "timeline" ? "h-full" : ""}>
                {view === "overview" && <Overview onNav={nav} />}
                {view === "timeline" && <Timeline selId={selFact?.id ?? null} onSelect={setSelFact} onScene={t => { nav("scene"); if (recon3d) setJump3d(t + Math.random()*0.0001); else setTimeout(() => sceneJump.current?.(t), 90); }} onDoc={(docId, bates) => { setDocFocus(bates); setDocView(docId); }} />}
                {view === "scene" && (
                  <div>
                    <div className="flex items-center gap-2 px-6 pt-4">
                      <div className="inline-flex rounded-lg border border-line bg-card p-0.5">
                        <button onClick={() => setRecon3d(true)} className={"text-[12px] font-semibold px-3 py-1.5 rounded-md transition-colors " + (recon3d ? "bg-ink text-white" : "text-ink-3 hover:text-ink")}>3D</button>
                        <button onClick={() => setRecon3d(false)} className={"text-[12px] font-semibold px-3 py-1.5 rounded-md transition-colors " + (!recon3d ? "bg-ink text-white" : "text-ink-3 hover:text-ink")}>2D</button>
                      </div>
                      
                    </div>
                    {recon3d
                      ? <Reconstruction3D onSource={openFactByBates} jumpT={jump3d} />
                      : <div className="p-[8px_24px_16px]"><Scene onSource={openFactByBates} onReady={j => { sceneJump.current = j; }} /></div>}
                  </div>
                )}
                {view === "contradictions" && <Contradictions />}
                {view === "hypotheses" && <Hypotheses onReveal={() => setReveal(true)} />}
                {view === "missing" && <Missing />}
                {view === "documents" && <Documents onOpen={setDocView} />}
              </motion.div>
            </AnimatePresence>
          )}
          {inCase && view === "timeline" && <SourceDrawer fact={selFact} onClose={() => setSelFact(null)} onScene={t => { nav("scene"); if (recon3d) setJump3d(t + Math.random()*0.0001); else setTimeout(() => sceneJump.current?.(t), 90); }} onOpenFullDoc={(id, bates) => setFullDoc({ id, bates })} />}
        </div>
      </div>

      {docView !== null && <DocViewer id={docView} focusBates={docFocus} onClose={() => { setDocView(null); setDocFocus(undefined); }} onFact={openFactByBates} onOpenFullDoc={(id, bates) => setFullDoc({ id, bates })} />}
      {fullDoc && <FullDoc docId={fullDoc.id} focusBates={fullDoc.bates} onClose={() => setFullDoc(null)} />}
      {reveal && <Reveal onClose={() => setReveal(false)} onNav={nav} />}
      {report && <Report onClose={() => setReport(false)} />}
      <CommandPalette onNav={nav} onFact={openFactById} />
    </div>
  );
}

function labelFor(v: string) {
  return ({ overview: "Overview", timeline: "Timeline", scene: "Reconstruction", contradictions: "Contradictions", hypotheses: "Hypotheses", missing: "Missing items", documents: "Documents" } as any)[v];
}

function Cases({ onOpen, onNew }: { onOpen: (id?: string) => void; onNew: () => void }) {
  const { live } = useCaseData();
  const [liveCases, setLiveCases] = useState<CaseOut[]>([]);
  useEffect(() => {
    if (!live) return;
    api.listCases().then(setLiveCases).catch(() => {});
  }, [live]);

  if (live) {
    return (
      <div className="max-w-[820px] mx-auto p-[52px_26px]">
        <div className="text-[26px] font-semibold tracking-display mb-5">Cases</div>
        {liveCases.length === 0 && <div className="text-ink-3 text-[13px] mb-4">No cases yet. Create one to get started.</div>}
        {liveCases.map(c => (
          <button key={c.id} onClick={() => onOpen(c.id)} disabled={c.status !== "ready"}
            className="w-full grid grid-cols-[1fr_auto] gap-[18px] items-center p-[22px_24px] bg-card border border-line rounded-xl shadow-s1 mb-3 hover:shadow-s2 hover:-translate-y-px transition-all group text-left relative overflow-hidden disabled:opacity-70">
            <div>
              <div className="text-[16px] font-semibold tracking-tightish">{c.name}</div>
              <div className="font-mono num text-[10.5px] text-ink-3 mt-1">{c.case_type} · {c.documents.length} documents</div>
              <div className="mt-2.5 flex items-center gap-2 text-[10.5px]">
                <span className={"font-mono num px-2 py-0.5 rounded-md " + (c.status === "ready" ? "bg-ok-bg text-ok" : c.status === "error" ? "bg-bad-bg text-bad" : "bg-warn-bg text-warn")}>
                  {c.status === "ready" ? "ready" : c.status === "error" ? "error" : `${c.status} ${c.progress}%`}
                </span>
              </div>
            </div>
            <span className="text-ink-5 text-[18px] group-hover:translate-x-0.5 group-hover:text-sig transition-all">→</span>
          </button>
        ))}
        <NewCaseButton onNew={onNew} />
      </div>
    );
  }

  return (
    <div className="max-w-[820px] mx-auto p-[52px_26px]">
      <div className="font-mono text-[10px] tracking-[.12em] uppercase text-ink-3 mb-1.5">{CASE.firm}</div>
      <div className="text-[26px] font-semibold tracking-display">Cases</div>
      <div className="flex gap-[30px] my-6 p-[18px_22px] bg-card border border-line rounded-[14px] shadow-s1">
        <Stat v={1} l="Active" plain /><Stat v={5714} l="Pages processed" /><Stat v={21} l="Documents" plain /><Stat v={`${ROI.paralegalHours} h`} l="Paralegal time saved" />
      </div>
      <button onClick={() => onOpen()} className="w-full grid grid-cols-[1fr_auto] gap-[18px] items-center p-[22px_24px] bg-card border border-line rounded-xl shadow-s1 mb-3 hover:shadow-s2 hover:-translate-y-px transition-all group text-left relative overflow-hidden">
        <span className="absolute left-0 top-0 bottom-0 w-[3px] bg-sig opacity-0 group-hover:opacity-100 transition-opacity" />
        <div>
          <div className="text-[16px] font-semibold tracking-tightish">{CASE.name}</div>
          <div className="font-mono num text-[10.5px] text-ink-3 mt-1">{CASE.no} · {CASE.court} · {CASE.type}</div>
          <div className="flex gap-2 mt-3">
            {[["247", "facts"], ["8", "contradictions"], ["4", "hypotheses"], ["4", "missing items"]].map(([n, l]) => (
              <span key={l} className="font-mono num text-[10px] text-ink-2 bg-paper border border-line rounded-md px-2.5 py-1"><b className="font-semibold">{n}</b> {l}</span>
            ))}
          </div>
          <div className="mt-2.5 flex items-center gap-2 text-[10.5px]">
            <span className="font-mono num px-2 py-0.5 rounded-md bg-ok-bg text-ok">~{ROI.paralegalHours} h saved</span>
          </div>
        </div>
        <span className="text-ink-5 text-[18px] group-hover:translate-x-0.5 group-hover:text-sig transition-all">→</span>
      </button>
      <NewCaseButton onNew={onNew} />
    </div>
  );
}
function NewCaseButton({ onNew }: { onNew: () => void }) {
  return (
    <button onClick={onNew} className="w-full border-[1.5px] border-dashed border-ink-5 rounded-xl p-[20px_24px] flex items-center gap-4 hover:border-sig hover:bg-sig-bg transition-all group text-left">
      <span className="w-[38px] h-[38px] rounded-[11px] bg-ink text-white flex items-center justify-center text-[17px] flex-shrink-0 group-hover:bg-sig transition-colors">+</span>
      <span><span className="font-semibold text-[13.5px]">New case</span><div className="text-ink-3 text-[12px] mt-0.5">Drop the file — depositions, records, logs, scans. No preparation required.</div></span>
    </button>
  );
}
function Stat({ v, l, plain }: { v: number | string; l: string; plain?: boolean }) {
  return (
    <div>
      <div className="text-[22px] font-semibold tracking-display">{typeof v === "number" && !plain ? <Counter to={v} /> : typeof v === "number" ? <Counter to={v} format={false} /> : v}</div>
      <div className="font-mono text-[8.5px] tracking-[.11em] uppercase text-ink-3 mt-0.5">{l}</div>
    </div>
  );
}

export default function App() {
  return (<StoreProvider><CaseDataProvider><AppInner /></CaseDataProvider></StoreProvider>);
}
