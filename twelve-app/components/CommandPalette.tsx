"use client";
import { useEffect, useState } from "react";
import { Search, ArrowRight } from "lucide-react";
import { FACTS } from "@/lib/facts";
import { DOCUMENTS } from "@/lib/data";

type Cmd = { label: string; hint: string; run: () => void };

export function CommandPalette({ onNav, onFact }: { onNav: (v: string) => void; onFact: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen(o => !o); }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const views: Cmd[] = [
    { label: "Overview", hint: "view", run: () => onNav("overview") },
    { label: "Timeline", hint: "view", run: () => onNav("timeline") },
    { label: "Reconstruction", hint: "view", run: () => onNav("scene") },
    { label: "Contradictions", hint: "view", run: () => onNav("contradictions") },
    { label: "Hypotheses", hint: "view", run: () => onNav("hypotheses") },
    { label: "Missing items", hint: "view", run: () => onNav("missing") },
    { label: "Documents", hint: "view", run: () => onNav("documents") },
  ];
  const factCmds: Cmd[] = FACTS.map(f => ({ label: f.text, hint: f.bates, run: () => onFact(f.id) }));
  const docCmds: Cmd[] = DOCUMENTS.map(d => ({ label: d.name, hint: d.code, run: () => onNav("documents") }));
  const all = [...views, ...factCmds, ...docCmds];
  const ql = q.toLowerCase();
  const results = ql ? all.filter(c => c.label.toLowerCase().includes(ql) || c.hint.toLowerCase().includes(ql)).slice(0, 9) : views;

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-start justify-center pt-[14vh] bg-ink/40 backdrop-blur-sm animate-vin"
      onClick={e => { if (e.target === e.currentTarget) setOpen(false); }}>
      <div className="w-[92%] max-w-[560px] bg-paper rounded-2xl shadow-s3 overflow-hidden border border-line">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-line-2">
          <Search size={16} className="text-ink-4" strokeWidth={1.75} />
          <input autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Search facts, documents, views…"
            className="flex-1 bg-transparent outline-none text-[14px] placeholder:text-ink-4" />
          <kbd className="font-mono text-[9px] text-ink-4 border border-line rounded px-1.5 py-0.5">ESC</kbd>
        </div>
        <div className="max-h-[340px] overflow-auto py-2">
          {results.length === 0 && <div className="px-4 py-6 text-center text-ink-3 text-[13px]">No matches.</div>}
          {results.map((c, i) => (
            <button key={i} onClick={() => { c.run(); setOpen(false); setQ(""); }}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-sig-bg group">
              <span className="flex-1 text-[13px] leading-snug line-clamp-1">{c.label}</span>
              <span className="font-mono num text-[10px] text-ink-4">{c.hint}</span>
              <ArrowRight size={13} className="text-ink-5 group-hover:text-sig" strokeWidth={1.75} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
