"use client";
import { createContext, useContext, useState, ReactNode } from "react";

// A shared note pinned to any element (fact, hypothesis, contradiction, finding, doc).
export interface Note {
  id: string;
  category: "Timeline" | "Reconstruction" | "Hypotheses" | "Contradictions" | "Missing" | "Documents";
  ref: string;        // e.g. fact bates, hypothesis key
  refLabel: string;   // human label
  text: string;
  ts: number;
}
export interface UserContradiction { id: string; title: string; a: string; b: string; }
export interface UserHypothesis { id: string; title: string; docs: number[]; pct: number; }
export interface ReportImage { id: string; dataUrl: string; caption: string; }

// ---- human-in-the-loop review layer ----------------------------------------
// The attorney never mutates source facts destructively; instead we keep an
// override map keyed by fact id. This preserves the audit trail ("attorney
// validated / edited / rejected") while letting the UI reflect the change.
export interface FactOverride {
  text?: string;
  status?: "documented" | "inference" | "disputed";
  rejected?: boolean;      // marked as a false positive (excluded from analysis)
  validated?: boolean;     // explicitly confirmed by the attorney
  mergedInto?: string;     // this entity/fact folded into another (bates)
  editedBy?: string;       // audit
}
export interface ManualFact {
  id: string;
  time: string;
  phase: "before" | "day" | "crash" | "after";
  text: string;
  status: "documented" | "inference" | "disputed";
  bates: string;           // e.g. "ATTY-0001"
}

interface Store {
  notes: Note[];
  addNote: (n: Omit<Note, "id" | "ts">) => void;
  removeNote: (id: string) => void;
  userContras: UserContradiction[];
  addContra: (c: Omit<UserContradiction, "id">) => void;
  removeContra: (id: string) => void;
  userHyps: UserHypothesis[];
  addHyp: (h: Omit<UserHypothesis, "id">) => void;
  removeHyp: (id: string) => void;
  images: ReportImage[];
  addImage: (dataUrl: string, caption: string) => void;
  removeImage: (id: string) => void;
  // review layer
  overrides: Record<string, FactOverride>;
  setOverride: (factId: string, patch: FactOverride) => void;
  clearOverride: (factId: string) => void;
  manualFacts: ManualFact[];
  addManualFact: (f: Omit<ManualFact, "id" | "bates">) => void;
  removeManualFact: (id: string) => void;
  // regeneration (L): explicit, not auto — recompute is costly
  dirty: boolean;           // a correction has been made since last regenerate
  regenSeq: number;         // bumps on regenerate → dependents recompute
  markDirty: () => void;
  regenerate: () => void;
}

const Ctx = createContext<Store | null>(null);
export function useStore() { const c = useContext(Ctx); if (!c) throw new Error("useStore outside provider"); return c; }

// Applies the attorney review layer to a base fact list: hides rejected/merged
// facts, patches text/status, and appends manual facts. The reconstruction and
// timeline read THIS, so a correction flows everywhere after Regenerate.
import type { Fact } from "@/lib/types";
export function applyReview(base: Fact[], overrides: Record<string, FactOverride>, manual: ManualFact[]): (Fact & { validated?: boolean; edited?: boolean })[] {
  const patched = base
    .filter(f => { const o = overrides[f.id]; return !(o?.rejected || o?.mergedInto); })
    .map(f => { const o = overrides[f.id]; if (!o) return f; return { ...f, text: o.text ?? f.text, status: o.status ?? f.status, validated: o.validated, edited: o.text !== undefined || o.status !== undefined } as any; });
  const man: any[] = manual.map((m, i) => ({ id: m.id, phase: m.phase, time: m.time, minute: m.phase === "day" ? 300 + i : undefined, sec: m.phase === "crash" ? 5 + i : undefined, sceneTime: undefined, status: m.status, text: m.text, doc: "Attorney entry", docId: -1, bates: m.bates, page: "manual", excerpt: m.text, highlight: "", confidence: 1, extractor: "attorney", verified: true, edited: true }));
  return [...patched, ...man];
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [notes, setNotes] = useState<Note[]>([]);
  const [userContras, setUserContras] = useState<UserContradiction[]>([]);
  const [userHyps, setUserHyps] = useState<UserHypothesis[]>([]);
  const [images, setImages] = useState<ReportImage[]>([]);
  const [overrides, setOverrides] = useState<Record<string, FactOverride>>({});
  const [manualFacts, setManualFacts] = useState<ManualFact[]>([]);
  const [dirty, setDirty] = useState(false);
  const [regenSeq, setRegenSeq] = useState(0);
  const uid = () => Math.random().toString(36).slice(2, 9);

  return (
    <Ctx.Provider value={{
      notes,
      addNote: n => setNotes(v => [...v, { ...n, id: uid(), ts: Date.now() }]),
      removeNote: id => setNotes(v => v.filter(x => x.id !== id)),
      userContras,
      addContra: c => setUserContras(v => [...v, { ...c, id: uid() }]),
      removeContra: id => setUserContras(v => v.filter(x => x.id !== id)),
      userHyps,
      addHyp: h => setUserHyps(v => [...v, { ...h, id: uid() }]),
      removeHyp: id => setUserHyps(v => v.filter(x => x.id !== id)),
      images,
      addImage: (dataUrl, caption) => setImages(v => [...v, { id: uid(), dataUrl, caption }]),
      removeImage: id => setImages(v => v.filter(x => x.id !== id)),
      // review layer — every change flips `dirty` so the UI can prompt a regenerate
      overrides,
      setOverride: (factId, patch) => { setOverrides(v => ({ ...v, [factId]: { ...v[factId], ...patch } })); setDirty(true); },
      clearOverride: factId => { setOverrides(v => { const n = { ...v }; delete n[factId]; return n; }); setDirty(true); },
      manualFacts,
      addManualFact: f => { setManualFacts(v => [...v, { ...f, id: uid(), bates: `ATTY-${String(v.length + 1).padStart(4, "0")}` }]); setDirty(true); },
      removeManualFact: id => { setManualFacts(v => v.filter(x => x.id !== id)); setDirty(true); },
      // regeneration (L) — explicit only
      dirty, regenSeq,
      markDirty: () => setDirty(true),
      regenerate: () => { setRegenSeq(s => s + 1); setDirty(false); },
    }}>{children}</Ctx.Provider>
  );
}

// a larger, tool-level note control (one per reconstruction view). Shows saved
// notes for that view inline and lets the analyst add more; all flow into the PDF.
export function ReconNote({ view }: { view: "2D" | "3D" }) {
  const { notes, addNote, removeNote } = useStore();
  const [txt, setTxt] = useState("");
  const label = `Reconstruction — ${view}`;
  const mine = notes.filter(n => n.category === "Reconstruction" && n.refLabel === label);
  return (
    <div className="bg-card border border-line rounded-xl shadow-s1 p-3.5 mt-3">
      <div className="flex items-center gap-2 mb-2">
        <span className="font-mono text-[9px] uppercase tracking-[.12em] text-ink-3">Analyst notes · {view} reconstruction</span>
        <span className="font-mono text-[9px] text-ink-4">→ compiled into the report</span>
      </div>
      <div className="flex gap-2">
        <input value={txt} onChange={e => setTxt(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && txt.trim()) { addNote({ category: "Reconstruction", ref: view, refLabel: label, text: txt.trim() }); setTxt(""); } }}
          placeholder={`Note on the ${view} reconstruction (e.g. “freeze at contact — left flank intrusion clearly precedes any Accord movement”)`}
          className="flex-1 text-[12px] px-3 py-2 rounded-lg border border-line bg-paper outline-none focus:border-sig" />
        <button onClick={() => { if (txt.trim()) { addNote({ category: "Reconstruction", ref: view, refLabel: label, text: txt.trim() }); setTxt(""); } }} className="text-[12px] font-semibold px-3 py-2 rounded-lg bg-ink text-white">Add</button>
      </div>
      {mine.length > 0 && (
        <div className="mt-2.5 space-y-1.5">
          {mine.map(n => (
            <div key={n.id} className="flex items-start gap-2 text-[11.5px] bg-paper border border-line rounded-lg p-2">
              <span className="flex-1 leading-snug text-ink-2">{n.text}</span>
              <button onClick={() => removeNote(n.id)} className="text-ink-4 hover:text-bad text-[12px]">✕</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// small reusable "add note" control
export function NotePin({ category, refId, refLabel }: { category: Note["category"]; refId: string; refLabel: string }) {
  const { addNote } = useStore();
  const [open, setOpen] = useState(false);
  const [txt, setTxt] = useState("");
  return (
    <span className="relative inline-block">
      <button onClick={() => setOpen(o => !o)} className="font-mono text-[9px] uppercase tracking-wide text-ink-4 hover:text-sig hover:border-sig border border-line rounded-md px-2 py-1 leading-none transition-colors inline-flex items-center gap-1"><span className="text-[11px] leading-none">+</span> note</button>
      {open && (
        <span className="absolute z-40 right-0 top-6 w-64 bg-card border border-line rounded-xl shadow-s2 p-2 block">
          <textarea autoFocus value={txt} onChange={e => setTxt(e.target.value)} placeholder="Note for the report…" className="w-full h-16 text-[12px] border border-line rounded-lg p-2 outline-none focus:border-sig resize-none" />
          <span className="flex gap-1.5 mt-1.5 justify-end">
            <button onClick={() => { setOpen(false); setTxt(""); }} className="text-[11px] px-2 py-1 text-ink-3">Cancel</button>
            <button onClick={() => { if (txt.trim()) addNote({ category, ref: refId, refLabel, text: txt.trim() }); setTxt(""); setOpen(false); }} className="text-[11px] px-2.5 py-1 rounded-md bg-ink text-white font-semibold">Save</button>
          </span>
        </span>
      )}
    </span>
  );
}
