"use client";
import { useMemo, useState } from "react";
import { Fact, FactStatus } from "@/lib/types";
import { statusMeta, CASE } from "@/lib/ui";
import { Play, FileText, Plus, RefreshCw } from "lucide-react";
import { NotePin, useStore, applyReview } from "@/lib/store";
import { useCaseData } from "@/lib/caseData";

// Horizontal timeline. Cards are packed into vertical lanes above a single bold
// baseline; each card drops a thin dotted connector to its exact point on the
// axis. The whole board fills the available height with no dead scroll zone.
const CARD_W = 188, GAP_X = 18, CARD_H = 96;
const LANE_TOP = 44, LANE_STEP = 112;                 // vertical lane spacing
const LANES = [0, 1, 2, 3].map(i => LANE_TOP + i * LANE_STEP);

// per-phase horizontal metric (px per unit)
const DAY_M0 = 240, DAY_PX = 2.0;                     // minutes -> px (day scale)
const CR_PX = 128;                                    // seconds -> px (crash scale)

export function Timeline({ selId, onSelect, onScene, onDoc }: { selId: string | null; onSelect: (f: Fact) => void; onScene: (t: number) => void; onDoc: (docId: number, bates: string) => void }) {
  const [filter, setFilter] = useState<"all" | FactStatus>("all");
  const [q, setQ] = useState("");
  const { overrides, manualFacts, addManualFact, dirty, regenerate, regenSeq } = useStore();
  const [adding, setAdding] = useState(false);

  // effective facts = base + attorney review layer (edits, rejections, manual).
  // Recomputed only when the inputs change; the timeline reflects corrections
  // immediately (cheap), while costly dependents (hypotheses/2D) wait for regen.
  const { facts: sourceFacts } = useCaseData();
  const effective = useMemo(() => applyReview(sourceFacts, overrides, manualFacts), [sourceFacts, overrides, manualFacts]);

  const vis = useMemo(() => effective.filter(f =>
    (filter === "all" || f.status === filter) &&
    (!q || f.text.toLowerCase().includes(q.toLowerCase()) || f.doc.toLowerCase().includes(q.toLowerCase()) || f.bates.toLowerCase().includes(q.toLowerCase()))
  ), [effective, filter, q]);

  const has = (p: string) => vis.some(f => f.phase === p);
  const phases = [
    { key: "before", label: "14 months prior", sub: "Jan 2024 – Mar 2025", kind: "stack" as const },
    { key: "day", label: "March 17 — driving day", sub: "04:00 → 14:30 CDT", kind: "axis" as const },
    { key: "crash", label: "The collision", sub: "14:31:54 → 14:32:20 · second scale", kind: "crash" as const },
    { key: "after", label: "After the crash", sub: "response · autopsy · discovery", kind: "stack" as const },
  ].filter(p => has(p.key));

  // build placements per phase to know the deepest lane actually used
  const built = phases.map(p => {
    const facts = vis.filter(f => f.phase === p.key);
    let placed: Placed[];
    let width: number;
    let ticks: { x: number; label: string }[] = [];
    if (p.kind === "axis") {
      const off = minVal(facts, f => (f.minute! - DAY_M0) * DAY_PX);
      placed = packAxis(facts, f => (f.minute! - DAY_M0) * DAY_PX - off + 40);
      width = spanOf(placed) + CARD_W + 60;
      ticks = axisTicks(facts, f => f.minute!, 60, v => `${String(Math.floor(v / 60)).padStart(2, "0")}:00`, m => (m - DAY_M0) * DAY_PX - off + 40);
    } else if (p.kind === "crash") {
      const off = minVal(facts, f => f.sec! * CR_PX);
      placed = packAxis(facts, f => f.sec! * CR_PX - off + 40);
      width = spanOf(placed) + CARD_W + 60;
      ticks = axisTicks(facts, f => f.sec!, 3, v => `+${v}s`, s => s * CR_PX - off + 40);
    } else {
      placed = packStacked(facts);
      width = Math.ceil(facts.length / 4) * (CARD_W + GAP_X) + 40;
    }
    return { p, placed, width, ticks };
  });

  const deepestLane = Math.max(0, ...built.flatMap(b => b.placed.map(pl => LANES.indexOf(pl.y)).filter(i => i >= 0)));
  const AXIS_Y = LANES[Math.min(LANES.length - 1, deepestLane)] + CARD_H + 30;
  const boardH = AXIS_Y + 48;

  return (
    <div className="h-full flex flex-col min-h-0">
      <div className="flex items-center gap-2 flex-wrap px-6 pt-4 pb-3 flex-shrink-0">
        <span className="font-semibold text-[15px] tracking-tightish mr-1.5">Timeline</span>
        <span className="font-mono num text-[10px] text-ink-3 mr-2">showing {vis.length} key facts of {CASE.factsTotal}</span>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search facts…"
          className="text-[12px] px-3 py-1.5 rounded-full border border-line bg-card w-[185px] outline-none focus:border-sig focus:ring-2 focus:ring-sig-bg" />
        {(["all", "documented", "inference", "disputed"] as const).map(f => (
          <button key={f} onClick={() => setFilter(f)} className={"text-[11.5px] font-medium px-2.5 py-1 rounded-full border transition-colors " + (filter === f ? "bg-ink text-white border-ink" : "bg-card border-line text-ink-2 hover:border-ink-4")}>
            {f[0].toUpperCase() + f.slice(1)}
          </button>
        ))}
        <div className="flex-1" />
        <button onClick={() => setAdding(true)} className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold px-3 py-1.5 rounded-lg border border-line bg-card hover:border-sig hover:text-sig"><Plus size={13} /> Add manual fact</button>
      </div>

      {/* regeneration bar (L): explicit recompute after a correction — never auto */}
      {dirty && (
        <div className="mx-6 mb-2 flex items-center gap-3 px-3.5 py-2 rounded-lg bg-warn-bg border border-warn/30 flex-shrink-0">
          <RefreshCw size={13} className="text-warn" />
          <span className="text-[11.5px] text-ink-2">You've corrected the record. The timeline is up to date — regenerate to recompute hypotheses and the 2D/3D positions that depend on it.</span>
          <div className="flex-1" />
          <button onClick={regenerate} className="text-[11.5px] font-semibold px-3 py-1.5 rounded-lg bg-ink text-white hover:bg-sig inline-flex items-center gap-1.5"><RefreshCw size={12} /> Regenerate hypotheses</button>
        </div>
      )}
      {!dirty && regenSeq > 0 && (
        <div className="mx-6 mb-2 flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-ok-bg border border-ok/20 flex-shrink-0">
          <span className="font-mono text-[10px] text-ok">✓ Analysis regenerated · hypotheses &amp; reconstruction updated from your corrections</span>
        </div>
      )}

      {adding && <AddManualFact onClose={() => setAdding(false)} onSave={f => { addManualFact(f); setAdding(false); }} />}
      {/* single horizontal scroller; vertical is locked so there is no dead zone */}
      <div className="flex-1 min-h-0 overflow-x-auto overflow-y-hidden px-6 pb-5">
        {vis.length === 0 ? (
          <div className="py-24 text-center text-ink-3 text-[13px]">No facts match the current filters.</div>
        ) : (
          <div className="relative flex h-full" style={{ minHeight: boardH }}>
            {built.map(({ p, placed, width, ticks }, pi) => (
              <div key={p.key} className="relative flex-shrink-0 h-full px-3 border-l border-dashed border-line first:border-l-0" style={{ width, background: p.kind === "crash" ? "rgba(43,72,255,.035)" : undefined }}>
                {/* phase header */}
                <div className="absolute top-0 left-3 right-3">
                  <div className="font-mono text-[10px] tracking-[.12em] uppercase text-ink-2 font-semibold">{p.label}</div>
                  <div className="text-[10.5px] text-ink-4 mt-0.5">{p.sub}</div>
                </div>

                {/* bold axis baseline for time-scaled phases */}
                {(p.kind === "axis" || p.kind === "crash") && (
                  <>
                    <div className="absolute left-0 right-0 rounded-full" style={{ top: AXIS_Y, height: 3, background: p.kind === "crash" ? "#2B48FF" : "#48506A" }} />
                    {ticks.map((tk, i) => (
                      <div key={i} className="absolute" style={{ left: tk.x, top: AXIS_Y - 7 }}>
                        <div style={{ width: 2, height: 14, background: p.kind === "crash" ? "#2B48FF" : "#48506A" }} />
                        <div className="font-mono text-[10px] font-semibold text-ink-2 mt-1 -ml-4 w-12 text-center">{tk.label}</div>
                      </div>
                    ))}
                  </>
                )}

                {/* connectors (dotted) from each card to its axis point */}
                {(p.kind === "axis" || p.kind === "crash") && (
                  <svg className="absolute inset-0 pointer-events-none overflow-visible" style={{ zIndex: 0 }}>
                    {placed.map(({ f, x, y, anchor }) => {
                      const sel = selId === f.id;
                      return <g key={f.id}>
                        <line x1={x + CARD_W / 2} y1={y + CARD_H} x2={anchor!} y2={AXIS_Y} stroke={sel ? "#2B48FF" : "rgba(120,127,148,.5)"} strokeWidth={sel ? 1.6 : 1} strokeDasharray="2 3" />
                        <circle cx={anchor!} cy={AXIS_Y} r={sel ? 4 : 3} fill={sel ? "#2B48FF" : "#8891A4"} />
                      </g>;
                    })}
                  </svg>
                )}

                {/* cards */}
                {placed.map(({ f, x, y }) => <Card key={f.id} f={f} x={x} y={y} selId={selId} onSelect={onSelect} onScene={onScene} onDoc={onDoc} />)}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

type Placed = { f: Fact; x: number; y: number; anchor?: number };
function minVal(facts: Fact[], xf: (f: Fact) => number) { return facts.length ? Math.min(...facts.map(xf)) : 0; }
function spanOf(placed: Placed[]) { return placed.length ? Math.max(...placed.map(p => p.x)) - Math.min(...placed.map(p => p.x)) : 0; }

function packAxis(facts: Fact[], xf: (f: Fact) => number): Placed[] {
  const sorted = [...facts].sort((a, b) => xf(a) - xf(b));
  const laneEnd = LANES.map(() => -Infinity);
  const out: Placed[] = [];
  for (const f of sorted) {
    const anchor = xf(f);
    const x = Math.max(6, anchor - CARD_W / 2);
    let lane = laneEnd.findIndex(end => x >= end + GAP_X);
    if (lane === -1) lane = laneEnd.indexOf(Math.min(...laneEnd));
    laneEnd[lane] = x + CARD_W;
    out.push({ f, x, y: LANES[lane], anchor });
  }
  return out;
}
function packStacked(facts: Fact[]): Placed[] {
  return facts.map((f, k) => ({ f, x: 20 + Math.floor(k / 4) * (CARD_W + GAP_X), y: LANES[k % 4] }));
}
function axisTicks(facts: Fact[], val: (f: Fact) => number, step: number, label: (v: number) => string, xpos: (v: number) => number) {
  if (!facts.length) return [];
  const vs = facts.map(val); const lo = Math.min(...vs), hi = Math.max(...vs);
  const out: { x: number; label: string }[] = [];
  const start = Math.floor(lo / step) * step, end = Math.ceil(hi / step) * step;
  for (let v = start; v <= end; v += step) out.push({ x: xpos(v), label: label(v) });
  return out;
}

function Card({ f, x, y, selId, onSelect, onScene, onDoc }: { f: Fact; x: number; y: number; selId: string | null; onSelect: (f: Fact) => void; onScene: (t: number) => void; onDoc: (docId: number, bates: string) => void }) {
  const m = statusMeta[f.status];
  const sel = selId === f.id;
  return (
    <div onClick={() => onSelect(f)} className={"absolute bg-card border rounded-[11px] px-3 py-2.5 cursor-pointer shadow-s1 transition-all hover:shadow-s2 hover:-translate-y-0.5 " + (sel ? "border-sig ring-2 ring-sig-bg z-10" : "border-line")}
      style={{ left: x, top: y, width: CARD_W, borderLeftWidth: 3, borderLeftColor: m.bar, zIndex: sel ? 20 : 1 }}>
      <div className="flex justify-between items-center mb-1.5">
        <span className="font-mono num text-[10px] text-ink-3">{f.time}</span>
        {f.sceneTime !== undefined && (
          <button onClick={e => { e.stopPropagation(); onScene(f.sceneTime!); }} className="font-mono text-[9px] text-vio inline-flex items-center gap-1 hover:underline">
            <Play size={7} fill="currentColor" /> scene
          </button>
        )}
      </div>
      <div className="text-[11.5px] leading-snug line-clamp-3 min-h-[42px]">{f.text}</div>
      <div className="flex items-center justify-between mt-2 h-[18px]">
        <button onClick={e => { e.stopPropagation(); onDoc(f.docId, f.bates); }} className="font-mono text-[9.5px] text-sig inline-flex items-center gap-1 hover:underline">
          <FileText size={9} /> {f.bates}
        </button>
        {sel && <NotePin category="Timeline" refId={f.bates} refLabel={f.text.slice(0, 60)} />}
      </div>
    </div>
  );
}

// attorney adds a fact the extractor missed
function AddManualFact({ onClose, onSave }: { onClose: () => void; onSave: (f: { time: string; phase: "before" | "day" | "crash" | "after"; text: string; status: FactStatus }) => void }) {
  const [text, setText] = useState("");
  const [time, setTime] = useState("14:32:00");
  const [phase, setPhase] = useState<"before" | "day" | "crash" | "after">("crash");
  const [status, setStatus] = useState<FactStatus>("documented");
  return (
    <div className="fixed inset-0 z-50 bg-ink/45 backdrop-blur-sm flex items-center justify-center" onClick={onClose}>
      <div className="bg-paper rounded-2xl w-[460px] max-w-[94%] p-5 shadow-s3" onClick={e => e.stopPropagation()}>
        <div className="font-semibold text-[15px] tracking-tightish mb-1">Add a manual fact</div>
        <div className="text-ink-3 text-[12px] mb-3">Attorney-entered facts are marked as such and carry into the analysis after you regenerate.</div>
        <textarea value={text} onChange={e => setText(e.target.value)} placeholder="State the fact…" className="w-full h-20 text-[13px] border border-line rounded-lg p-2.5 outline-none focus:border-sig resize-none mb-2" />
        <div className="grid grid-cols-2 gap-2 mb-2">
          <div><div className="font-mono text-[8.5px] uppercase tracking-wide text-ink-3 mb-1">Time</div><input value={time} onChange={e => setTime(e.target.value)} className="w-full text-[12px] border border-line rounded-lg px-2.5 py-1.5 outline-none focus:border-sig font-mono" /></div>
          <div><div className="font-mono text-[8.5px] uppercase tracking-wide text-ink-3 mb-1">Phase</div>
            <select value={phase} onChange={e => setPhase(e.target.value as any)} className="w-full text-[12px] border border-line rounded-lg px-2 py-1.5 outline-none focus:border-sig bg-card">
              <option value="before">14 months prior</option><option value="day">Driving day</option><option value="crash">Collision</option><option value="after">After</option>
            </select>
          </div>
        </div>
        <div className="font-mono text-[8.5px] uppercase tracking-wide text-ink-3 mb-1">Status</div>
        <div className="flex gap-1.5 mb-4">
          {(["documented", "inference", "disputed"] as FactStatus[]).map(s => (
            <button key={s} onClick={() => setStatus(s)} className={"flex-1 text-[11px] py-1.5 rounded-lg border capitalize " + (status === s ? "bg-ink text-white border-ink" : "border-line text-ink-3 hover:border-ink-4")}>{s}</button>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="text-[12.5px] px-4 py-2 text-ink-3">Cancel</button>
          <button onClick={() => { if (text.trim()) onSave({ text: text.trim(), time, phase, status }); }} className="text-[12.5px] font-semibold px-4 py-2 rounded-lg bg-ink text-white hover:bg-ink/90">Add fact</button>
        </div>
      </div>
    </div>
  );
}
