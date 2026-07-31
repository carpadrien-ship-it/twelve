"use client";
import { Brain, Clock, Box, AlertTriangle, Lightbulb, Search, Files } from "lucide-react";
import { CASE } from "@/lib/ui";
import { HYPOTHESES, CONTRADICTIONS, MISSING, DOCUMENTS } from "@/lib/data";
import { useCaseData } from "@/lib/caseData";

export function Sidebar({ view, onNav, onCases }: { view: string; onNav: (v: string) => void; onCases: () => void }) {
  const { live, readonly, facts, contradictions, docIndex } = useCaseData();
  // The reconstruction (2D/3D) is deterministic geometry authored for the sample
  // case. A freshly-uploaded live case has facts but no geometry, so we hide that
  // view for live non-sample cases and show it for the demo/sample.
  const hasGeometry = !live || readonly;
  const liveFactCt = facts.length;
  const liveContraCt = contradictions.length;
  const liveDocCt = docIndex.length || DOCUMENTS.length;

  const NAV = [
    { group: "Analysis", items: [
      { v: "overview", label: "Overview", Icon: Brain },
      { v: "timeline", label: "Timeline", Icon: Clock, ct: live && !readonly ? liveFactCt : 247 },
      ...(hasGeometry ? [{ v: "scene", label: "Reconstruction", Icon: Box }] : []),
    ]},
    { group: "Findings", items: [
      { v: "contradictions", label: "Contradictions", Icon: AlertTriangle, ct: live && !readonly ? liveContraCt : CONTRADICTIONS.length },
      { v: "hypotheses", label: "Hypotheses", Icon: Lightbulb, ct: HYPOTHESES.length },
      ...(!(live && !readonly) ? [{ v: "missing", label: "Missing items", Icon: Search, ct: MISSING.length }] : []),
    ]},
    { group: "Files", items: [
      { v: "documents", label: "Documents", Icon: Files, ct: liveDocCt },
    ]},
  ];
  return (
    <nav className="w-[242px] flex-shrink-0 flex flex-col text-[#E8EAF0] seam" style={{ background: "linear-gradient(178deg,#0B1329,#0A1633 60%)" }}>
      <div className="px-[18px] pt-[18px] pb-3.5 border-b border-white/[.08]">
        <button onClick={onCases} className="flex items-center gap-2 opacity-90 hover:opacity-100">
          <svg width="21" height="18" viewBox="0 0 46 40"><rect width="16" height="40" rx="2.5" fill="#E8EAF0" /><rect x="22" width="24" height="17" rx="2.5" fill="#E8EAF0" /><rect x="22" y="23" width="24" height="17" rx="2.5" fill="#E8EAF0" /></svg>
          <span className="font-semibold text-[14px] tracking-tightish">twelve</span>
        </button>
        <div className="mt-3.5 font-semibold text-[13.5px] tracking-tightish leading-snug">{CASE.name}</div>
        <div className="font-mono text-[9.5px] text-[#7C87A6] mt-1 num tracking-wide">{CASE.no} · DALLAS CO. · WRONGFUL DEATH</div>
      </div>
      <div className="p-3 flex flex-col gap-px overflow-y-auto">
        {NAV.map(g => (
          <div key={g.group}>
            <div className="font-mono text-[9px] tracking-[.14em] uppercase text-[#5C6685] px-2 pt-3.5 pb-1.5">{g.group}</div>
            {g.items.map(({ v, label, Icon, ct }: any) => {
              const on = view === v;
              return (
                <button key={v} onClick={() => onNav(v)} className={"w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[9px] text-[13px] font-medium text-left transition-all " + (on ? "bg-paper text-ink shadow-s2" : "text-[#B9C0D4] hover:bg-white/[.07] hover:text-[#E8EAF0]")}>
                  <Icon size={14} strokeWidth={1.5} className={on ? "opacity-100" : "opacity-75"} />
                  {label}
                  {ct !== undefined && <span className={"ml-auto font-mono text-[10px] " + (on ? "text-ink-4" : "text-[#6E7894]")}>{ct}</span>}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </nav>
  );
}

