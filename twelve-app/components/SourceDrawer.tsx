"use client";
import { useState } from "react";
import { Fact, FactStatus } from "@/lib/types";
import { statusMeta } from "@/lib/ui";
import { X, FileText, Play, Check, Trash2, Pencil, ShieldCheck } from "lucide-react";
import { useStore } from "@/lib/store";

export function SourceDrawer({ fact, onClose, onScene, onOpenFullDoc }: { fact: Fact | null; onClose: () => void; onScene: (t: number) => void; onOpenFullDoc: (id: number, bates?: string) => void }) {
  const open = !!fact;
  return (
    <div className={"absolute left-0 right-0 bottom-0 bg-card border-t border-line z-20 h-[312px] flex flex-col transition-transform duration-200 " + (open ? "translate-y-0" : "translate-y-full")}
      style={{ boxShadow: "0 -14px 44px rgba(10,22,51,.13)" }}>
      {fact && <>
        <div className="flex items-center gap-3 px-5 py-2.5 border-b border-line-2">
          <FileText size={14} className="text-ink-4" strokeWidth={1.75} />
          <b className="text-[12.5px]">{fact.doc}</b>
          <span className="font-mono num text-[9.5px] text-ink-3">{fact.bates} · {fact.page}</span>
          <button onClick={onClose} className="ml-auto text-ink-4 hover:text-ink px-1.5"><X size={15} /></button>
        </div>
        <div className="flex-1 overflow-auto px-5 py-3.5 grid grid-cols-1 md:grid-cols-[1fr_260px_240px] gap-4">
          <ScanPage fact={fact} />
          <ReviewPanel fact={fact} />
          <Meta fact={fact} onScene={onScene} onOpenFullDoc={onOpenFullDoc} />
        </div>
      </>}
    </div>
  );
}

// ---- human-in-the-loop review controls (K) ----
function ReviewPanel({ fact }: { fact: Fact }) {
  const { overrides, setOverride, clearOverride } = useStore();
  const o = overrides[fact.id] ?? {};
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(o.text ?? fact.text);
  const effStatus = (o.status ?? fact.status) as FactStatus;

  return (
    <div className="border-l border-line-2 pl-4">
      <div className="font-mono text-[8.5px] uppercase tracking-[.12em] text-ink-3 mb-2">Attorney review</div>

      {/* validated / edited / rejected state chip */}
      {o.rejected ? <Chip tone="bad">Rejected — excluded</Chip>
        : o.validated ? <Chip tone="ok">Validated by you</Chip>
        : (o.text || o.status) ? <Chip tone="warn">Edited</Chip>
        : <Chip tone="ink">Not yet reviewed</Chip>}

      {/* editable text */}
      {editing ? (
        <div className="mt-2">
          <textarea value={draft} onChange={e => setDraft(e.target.value)} className="w-full h-20 text-[11.5px] border border-line rounded-lg p-2 outline-none focus:border-sig resize-none" />
          <div className="flex gap-1.5 justify-end mt-1">
            <button onClick={() => { setDraft(o.text ?? fact.text); setEditing(false); }} className="text-[10.5px] px-2 py-1 text-ink-3">Cancel</button>
            <button onClick={() => { setOverride(fact.id, { text: draft.trim() }); setEditing(false); }} className="text-[10.5px] font-semibold px-2.5 py-1 rounded-md bg-ink text-white">Save edit</button>
          </div>
        </div>
      ) : (
        <button onClick={() => setEditing(true)} className="mt-2 w-full flex items-center gap-1.5 text-[11px] py-1.5 px-2 rounded-lg border border-line hover:border-sig hover:text-sig"><Pencil size={11} /> Correct the fact text</button>
      )}

      {/* status change */}
      <div className="mt-2">
        <div className="font-mono text-[8px] uppercase tracking-wide text-ink-4 mb-1">Status</div>
        <div className="flex gap-1">
          {(["documented", "inference", "disputed"] as FactStatus[]).map(s => (
            <button key={s} onClick={() => setOverride(fact.id, { status: s })} className={"flex-1 text-[9.5px] py-1 rounded-md border capitalize transition-colors " + (effStatus === s ? "bg-ink text-white border-ink" : "border-line text-ink-3 hover:border-ink-4")}>{s}</button>
          ))}
        </div>
      </div>

      {/* actions */}
      <div className="mt-2.5 grid grid-cols-2 gap-1.5">
        <button onClick={() => setOverride(fact.id, { validated: true, rejected: false })} className="flex items-center justify-center gap-1 text-[10.5px] font-semibold py-1.5 rounded-lg bg-ok-bg text-ok hover:brightness-95"><ShieldCheck size={12} /> Validate</button>
        <button onClick={() => setOverride(fact.id, { rejected: !o.rejected, validated: false })} className={"flex items-center justify-center gap-1 text-[10.5px] font-semibold py-1.5 rounded-lg " + (o.rejected ? "bg-ink text-white" : "bg-bad-bg text-bad hover:brightness-95")}><Trash2 size={12} /> {o.rejected ? "Restore" : "False positive"}</button>
      </div>
      {(o.text || o.status || o.validated || o.rejected) && (
        <button onClick={() => clearOverride(fact.id)} className="mt-1.5 w-full text-[10px] text-ink-4 hover:text-ink">Reset to extracted</button>
      )}
    </div>
  );
}
function Chip({ children, tone }: { children: React.ReactNode; tone: "ok" | "bad" | "warn" | "ink" }) {
  const c = { ok: "bg-ok-bg text-ok", bad: "bg-bad-bg text-bad", warn: "bg-warn-bg text-warn", ink: "bg-line-2 text-ink-3" }[tone];
  return <span className={"inline-block font-mono text-[8.5px] uppercase tracking-wide px-2 py-0.5 rounded-full " + c}>{children}</span>;
}

function ScanPage({ fact }: { fact: Fact }) {
  const lines = fact.excerpt.split("\n");
  const hlParts = fact.highlight.split("\n").filter(Boolean);
  return (
    <div className="scan border border-line rounded-md px-4 pt-3.5 pb-6 relative">
      {lines.map((l, i) => {
        let node: React.ReactNode = l || " ";
        const hit = hlParts.find(h => l.includes(h));
        if (hit) { const [a, b] = l.split(hit); node = <>{a}<mark className="bg-[#FFF0A0] rounded-sm px-0.5">{hit}</mark>{b}</>; }
        return (
          <div key={i} className="flex gap-2.5 py-[1.5px] font-mono text-[10px] leading-[1.6] text-[#2E3850]">
            <span className="text-ink-5 text-[8.5px] min-w-[16px] text-right pt-0.5 select-none">{i + 1}</span>
            <span className="flex-1 whitespace-pre-wrap">{node}</span>
          </div>
        );
      })}
      <div className="scanstamp absolute right-6 top-4 text-[8px] px-2 py-1 rounded-sm">CERTIFIED COPY</div>
      <div className="absolute right-2.5 bottom-1.5 font-mono text-[8px] tracking-wide text-ink-4">{fact.bates}</div>
    </div>
  );
}

function Meta({ fact, onScene, onOpenFullDoc }: { fact: Fact; onScene: (t: number) => void; onOpenFullDoc: (id: number, bates?: string) => void }) {
  const m = statusMeta[fact.status];
  return (
    <div className="text-[11.5px]">
      <MRow label="Status"><span className={"font-mono text-[8.5px] uppercase tracking-wide px-1.5 py-0.5 rounded-full " + m.chip}>{m.label}</span></MRow>
      <MRow label="Document"><b className="text-[11px] text-right">{fact.doc}</b></MRow>
      <MRow label="Bates"><span className="font-mono num text-[10.5px]">{fact.bates}</span></MRow>
      <MRow label="Location"><span className="font-mono num text-[10.5px]">{fact.page}</span></MRow>
      <div className="mt-2.5 pt-2.5 border-t border-line-2">
        <div className="font-mono text-[8px] tracking-[.11em] uppercase text-ink-3 mb-2">Audit trail</div>
        <MRow label="Extractor"><span className="font-mono text-[10px]">{fact.extractor}</span></MRow>
        <MRow label="Source-verified">{fact.verified ? <span className="text-ok font-medium">✓ against page</span> : <span className="text-warn">pending</span>}</MRow>
        <MRow label="Confidence">
          <span className="flex items-center gap-1.5">
            <span className="w-14 h-1.5 rounded-full bg-line-2 overflow-hidden inline-block"><span className="block h-full rounded-full" style={{ width: `${fact.confidence * 100}%`, background: fact.confidence > .9 ? "#0E7A4B" : fact.confidence > .8 ? "#B0620A" : "#C02626" }} /></span>
            <span className="font-mono num text-[10px]">{Math.round(fact.confidence * 100)}%</span>
          </span>
        </MRow>
      </div>
      <div className="mt-3 space-y-1.5">
        {fact.sceneTime !== undefined && (
          <button onClick={() => onScene(fact.sceneTime!)} className="w-full flex items-center justify-center gap-1.5 text-[11px] font-semibold py-1.5 rounded-lg bg-ink text-white hover:bg-sig transition-colors">
            <Play size={11} fill="white" /> Open in timeline · {fact.time}
          </button>
        )}
        <button onClick={() => onOpenFullDoc(fact.docId, fact.bates)} className="w-full flex items-center justify-center gap-1.5 text-[11px] font-semibold py-1.5 rounded-lg bg-card border border-line hover:border-sig hover:text-sig transition-colors">
          <FileText size={11} /> Open in the document
        </button>
      </div>
    </div>
  );
}
function MRow({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="py-1.5 border-b border-line-2 flex justify-between items-baseline gap-2 last:border-0"><span className="text-ink-3">{label}</span><span>{children}</span></div>;
}
