"use client";
import { useEffect, useRef, useState, useCallback } from "react";
import { Play, Pause, ZoomIn, ZoomOut } from "lucide-react";
import { KM } from "@/lib/data";
import { fmtScene } from "@/lib/ui";
import { solve, truckSpeedMph, IMPACT_T, IMPACT_POINT } from "@/lib/solver";
import { LANE_W, FT, TRUCK, CAR, stationToX } from "@/lib/scene3d";
import { ReconNote } from "@/lib/store";

const T_END = 22;
type Cam = "fix" | "fol" | "zm";
const ROADW_M = LANE_W * 3;                        // paved width (m)

// The SVG viewBox is a fixed pixel canvas. We map WORLD METRES -> canvas px with a
// SINGLE uniform scale for both axes, so vehicle proportions are always exact
// (never stretched). Camera modes only change the world CENTRE and the metres-
// per-pixel (zoom) — the aspect ratio never changes.
const CANVAS_W = 1000, CANVAS_H = 300;
const ROAD_PX = 200;                               // px height allotted to the 3 lanes
const PX_PER_M = ROAD_PX / ROADW_M;                // vertical: fixed (lanes fill ROAD_PX)

export function Scene({ onSource, onReady }: { onSource: (bates: string) => void; onReady?: (jump: (t: number) => void) => void }) {
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [cam, setCam] = useState<Cam>("fix");
  const [zoom, setZoom] = useState(1);             // user zoom multiplier
  const [sel, setSel] = useState<"truck" | "car" | null>(null);
  const raf = useRef<number>();
  const last = useRef<number>();
  useEffect(() => { onReady?.((tt: number) => { setPlaying(false); setT(Math.max(0, Math.min(26, tt))); }); }, [onReady]);

  useEffect(() => {
    if (!playing) return;
    const loop = (now: number) => {
      if (!last.current) last.current = now;
      setT(prev => { const n = Math.min(T_END, prev + (now - last.current!) / 1000 * 1.1); last.current = now; if (n >= T_END) setPlaying(false); return n; });
      last.current = now;
      raf.current = requestAnimationFrame(loop);
    };
    raf.current = requestAnimationFrame(loop);
    return () => { if (raf.current) cancelAnimationFrame(raf.current); last.current = undefined; };
  }, [playing]);

  const st = solve(t);
  const truckXm = st.truck.xM;
  // 3D-coherent anti-clip: car right edge must not cross tractor left edge abreast
  const carZ = (() => {
    const truckLeftZ = st.truck.z - TRUCK.tractorW / 2;
    const carRightZ = st.car.z + CAR.w / 2;
    const abreast = Math.abs(st.truck.xM - st.car.xM) < (TRUCK.tractorLen / 2 + CAR.len / 2);
    if (abreast && carRightZ > truckLeftZ - 0.04) return truckLeftZ - 0.04 - CAR.w / 2;
    return st.car.z;
  })();

  // --- camera: choose world centre (x, in metres) and a uniform zoom factor ---
  // Base view spans a fixed length of road so the scene reads clearly; FOLLOW and
  // IMPACT tighten it. Vertical scale is fixed; horizontal uses the SAME scale,
  // then we scale the whole group so both axes zoom together (no distortion).
  const baseSpanM = 150;                            // metres of road across canvas at zoom 1, FIXED cam
  const camSpanM = (cam === "zm" ? 48 : cam === "fol" ? 90 : baseSpanM) / zoom;
  const scale = (CANVAS_W / camSpanM) / PX_PER_M;   // uniform multiplier applied to the whole world group
  const centreXm = cam === "zm" ? IMPACT_POINT.xM
    : cam === "fol" ? truckXm
    : (IMPACT_POINT.xM);                             // FIXED now also centres on the event so it's always visible

  // world->canvas: pure metric px (metres * PX_PER_M), then a single uniform
  // scale + translate centres the chosen point on the canvas. Both axes use the
  // same scale, so proportions are always exact and centring holds at any zoom.
  const Xw = (xm: number) => xm * PX_PER_M;
  const Yw = (zm: number) => zm * PX_PER_M;
  const groupTx = CANVAS_W / 2 - centreXm * PX_PER_M * scale;
  const groupTy = CANVAS_H / 2 - (ROADW_M / 2) * PX_PER_M * scale;   // road centred vertically at any zoom

  const e = { v: truckSpeedMph(t), b: t < 6.5 ? "ON" : t < 11.2 ? "OFF" : "ON · ABS" };
  const impact = st.impactActive;

  // vehicle dims in PRE-SCALE px (uniform, correct aspect)
  const carL = CAR.len * PX_PER_M, carW = CAR.w * PX_PER_M;
  const trL = TRUCK.tractorLen * PX_PER_M, trW = TRUCK.tractorW * PX_PER_M;
  const tlL = TRUCK.trailerLen * PX_PER_M, tlW = TRUCK.trailerW * PX_PER_M;

  const trail = (pick: (s: ReturnType<typeof solve>) => { xM: number; z: number }) => {
    let d = ""; for (let tt = 0; tt <= t + 1e-6; tt += .25) { const p = pick(solve(tt)); d += (d ? "L" : "M") + Xw(p.xM).toFixed(1) + " " + Yw(p.z).toFixed(1) + " "; } return d;
  };
  const skids = () => {
    if (t <= 6.5) return null;
    const pts: string[] = ["", ""];
    for (let tt = 6.5; tt <= Math.min(t, 13); tt += .2) {
      const s = solve(tt); const yaw = s.truck.yaw * Math.PI / 180;
      const rx = Xw(s.truck.xM - Math.cos(yaw) * TRUCK.tractorLen / 2);
      const cy = Yw(s.truck.z);
      pts[0] += (pts[0] ? "L" : "M") + rx.toFixed(1) + " " + (cy - trW * 0.32).toFixed(1) + " ";
      pts[1] += (pts[1] ? "L" : "M") + rx.toFixed(1) + " " + (cy + trW * 0.32).toFixed(1) + " ";
    }
    return pts.map((d, i) => <path key={i} d={d} stroke="rgba(20,22,28,.55)" strokeWidth={trW * 0.16} fill="none" strokeLinecap="round" />);
  };

  const anchors: [number, string][] = [
    [Math.round(solve(6.5).truck.xFt), "P1"],
    [Math.round(solve(9.5).truck.xFt), "P3"],
    [Math.round(IMPACT_POINT.stationFt), "contact"],
    [1848, "FR2"],
  ];

  // road extent in metres (draw generously around the whole event)
  const roadFromM = stationToX(500), roadToM = stationToX(2300);

  return (
    <div>
      <div className="rounded-2xl overflow-hidden border border-line shadow-s1 bg-[#E7E6DE]">
        <svg viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`} className="w-full block" style={{ aspectRatio: `${CANVAS_W} / ${CANVAS_H}` }} preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="road2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#51565E" /><stop offset=".5" stopColor="#474D55" /><stop offset="1" stopColor="#40454D" /></linearGradient>
            <linearGradient id="trailerG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F5F3EB" /><stop offset="1" stopColor="#D8D6CC" /></linearGradient>
            <linearGradient id="cabG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#26386A" /><stop offset="1" stopColor="#0A1633" /></linearGradient>
            <linearGradient id="carG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#D2D5DD" /><stop offset="1" stopColor="#A6ABB6" /></linearGradient>
            <filter id="soft2" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="1.4" /></filter>
            <radialGradient id="flash2"><stop offset="0" stopColor="rgba(255,247,200,.95)" /><stop offset="1" stopColor="rgba(255,214,120,0)" /></radialGradient>
          </defs>

          {/* backdrop */}
          <rect width={CANVAS_W} height={CANVAS_H} fill="#E7E6DE" />

          {/* WORLD GROUP — single uniform scale keeps aspect correct on both axes */}
          <g transform={`translate(${groupTx} ${groupTy}) scale(${scale})`}>
            {/* grass */}
            <rect x={Xw(roadFromM)} y={Yw(ROADW_M)} width={Xw(roadToM) - Xw(roadFromM)} height={200} fill="#D7DBCB" />
            <rect x={Xw(roadFromM)} y={Yw(0) - 40} width={Xw(roadToM) - Xw(roadFromM)} height={40} fill="#D6DAD0" />
            {/* median barrier */}
            <rect x={Xw(roadFromM)} y={Yw(0) - 4} width={Xw(roadToM) - Xw(roadFromM)} height={4} fill="#9BA0A8" />
            <rect x={Xw(roadFromM)} y={Yw(0) - 8} width={Xw(roadToM) - Xw(roadFromM)} height={4} fill="#C4C8BF" />
            {/* road surface */}
            <rect x={Xw(roadFromM)} y={Yw(0)} width={Xw(roadToM) - Xw(roadFromM)} height={ROADW_M * PX_PER_M} fill="url(#road2)" />
            {/* lane lines */}
            {[1, 2].map(i => <line key={i} x1={Xw(roadFromM)} y1={Yw(LANE_W * i)} x2={Xw(roadToM)} y2={Yw(LANE_W * i)} stroke="rgba(242,240,232,.75)" strokeWidth={1.4} strokeDasharray="10 8" />)}
            <line x1={Xw(roadFromM)} y1={Yw(0)} x2={Xw(roadToM)} y2={Yw(0)} stroke="#F2F0E8" strokeWidth={1.4} />
            <line x1={Xw(roadFromM)} y1={Yw(ROADW_M)} x2={Xw(roadToM)} y2={Yw(ROADW_M)} stroke="#F2F0E8" strokeWidth={2} />

            {/* station anchors */}
            {anchors.map(([s, n], i) => { const x = Xw(stationToX(s)); return <g key={i}><line x1={x} y1={Yw(0)} x2={x} y2={Yw(ROADW_M)} stroke="rgba(242,240,232,.2)" strokeWidth={0.8} /><text x={x + 2} y={Yw(ROADW_M) + 12} fill="#7C8598" fontSize={8} fontFamily="Geist Mono">{n}</text></g>; })}

            {/* trails + skids */}
            <path d={trail(s => s.car)} stroke="rgba(150,155,168,.55)" strokeWidth={1.2} fill="none" strokeDasharray="1.5 4" />
            <path d={trail(s => s.truck)} stroke="rgba(10,22,51,.36)" strokeWidth={1.5} fill="none" strokeDasharray="1.5 4" />
            {skids()}

            {/* CAR */}
            <g transform={`translate(${Xw(st.car.xM)} ${Yw(carZ)}) rotate(${st.car.yaw})`} onClick={() => setSel("car")} style={{ cursor: "pointer" }}>
              <rect x={-carL / 2} y={-carW / 2 + 1.2} width={carL} height={carW} rx={carW * .28} fill="rgba(10,22,51,.16)" filter="url(#soft2)" />
              <rect x={-carL / 2} y={-carW / 2} width={carL} height={carW} rx={carW * .3} fill="url(#carG)" stroke="#0A1633" strokeWidth={0.7} />
              <rect x={-carL * .16} y={-carW * .34} width={carL * .4} height={carW * .68} rx={carW * .16} fill="#8A9AC0" opacity=".92" />
              {sel === "car" && <rect x={-carL / 2 - 1.5} y={-carW / 2 - 1.5} width={carL + 3} height={carW + 3} rx={carW * .4} fill="none" stroke="#2B48FF" strokeWidth={1.2} />}
            </g>
            <text x={Xw(st.car.xM)} y={Yw(carZ) + carW * 1.4} textAnchor="middle" fill="#3B4256" fontSize={7.5} fontFamily="Geist Mono" fontWeight={600}>MARTINEZ</text>

            {/* TRUCK: tractor + trailer, articulated */}
            <g transform={`translate(${Xw(st.truck.xM)} ${Yw(st.truck.z)})`} onClick={() => setSel("truck")} style={{ cursor: "pointer" }}>
              <g transform={`rotate(${st.truck.yaw})`}>
                {/* trailer hinged at rear of tractor */}
                <g transform={`translate(${-trL / 2},0) rotate(${st.trailerYaw - st.truck.yaw})`}>
                  <rect x={-tlL} y={-tlW / 2 + 1.2} width={tlL} height={tlW} rx={2} fill="rgba(10,22,51,.18)" filter="url(#soft2)" />
                  <rect x={-tlL} y={-tlW / 2} width={tlL} height={tlW} rx={2} fill="url(#trailerG)" stroke="#0A1633" strokeWidth={0.7} />
                  {Array.from({ length: 7 }, (_, k) => <line key={k} x1={-tlL + tlL * (k + 1) / 8} y1={-tlW / 2 + 0.8} x2={-tlL + tlL * (k + 1) / 8} y2={tlW / 2 - 0.8} stroke="rgba(10,22,51,.1)" strokeWidth={0.4} />)}
                </g>
                {/* tractor */}
                <rect x={-trL / 2} y={-trW / 2} width={trL} height={trW} rx={1.6} fill="url(#cabG)" stroke="#060C1E" strokeWidth={0.7} />
                <rect x={trL * .1} y={-trW * .4} width={trL * .22} height={trW * .8} rx={1} fill="#5E79C8" />
                <rect x={-trL / 2} y={-trW * .12} width={trL} height={trW * .24} fill="#2B48FF" opacity=".5" />
                {[-1, 1].map(sy => <rect key={sy} x={trL / 2 - trL * .06} y={sy * trW * .28} width={trL * .05} height={trW * .16} rx={0.4} fill="#FDF3C0" />)}
              </g>
              {sel === "truck" && <g transform={`rotate(${st.truck.yaw})`}><rect x={-trL / 2 - tlL - 2} y={-Math.max(trW, tlW) / 2 - 2} width={trL + tlL + 4} height={Math.max(trW, tlW) + 4} rx={2} fill="none" stroke="#2B48FF" strokeWidth={1.2} /></g>}
            </g>
            <text x={Xw(st.truck.xM) + trL * .1} y={Yw(st.truck.z) - trW * 1.05} textAnchor="middle" fill="#3B4256" fontSize={7.5} fontFamily="Geist Mono" fontWeight={600}>APEX 4417</text>

            {/* impact flash */}
            {impact && <circle cx={Xw(IMPACT_POINT.xM)} cy={Yw(IMPACT_POINT.z)} r={carL * 0.8} fill="url(#flash2)" opacity={Math.max(0, 1 - Math.abs(t - IMPACT_T) / 0.6)} />}

            {/* lane captions inside the world so they track the road */}
            <text x={Xw(centreXm) - camSpanM * PX_PER_M * 0.46} y={Yw(LANE_W * 0.5) + 3} fill="rgba(242,240,232,.55)" fontSize={7} fontFamily="Geist Mono">LANE 1</text>
            <text x={Xw(centreXm) - camSpanM * PX_PER_M * 0.46} y={Yw(LANE_W * 1.5) + 3} fill="rgba(242,240,232,.55)" fontSize={7} fontFamily="Geist Mono">LANE 2 · MARTINEZ</text>
            <text x={Xw(centreXm) - camSpanM * PX_PER_M * 0.46} y={Yw(LANE_W * 2.5) + 3} fill="rgba(242,240,232,.55)" fontSize={7} fontFamily="Geist Mono">LANE 3 · JOHNSON</text>
          </g>

          {/* fixed overlays (not scaled) */}
          <text x={12} y={20} fill="#6E7480" fontSize={10} fontFamily="Geist Mono">CENTER BARRIER · I-45 NB · MM 142</text>
          <g><rect x={CANVAS_W - 176} y={10} width={166} height={58} rx={9} fill="rgba(10,22,51,.88)" />
            <text x={CANVAS_W - 164} y={27} fill="#F0EFE9" fontSize={9.5} fontWeight={600} fontFamily="Geist">ECM · corrected CDT</text>
            <text x={CANVAS_W - 164} y={43} fill="#9FB0FF" fontSize={10.5} fontFamily="Geist Mono">speed  {e.v.toFixed(1)} mph</text>
            <text x={CANVAS_W - 164} y={59} fill="#9FB0FF" fontSize={10.5} fontFamily="Geist Mono">brake  {e.b}</text>
          </g>
        </svg>

        <div className="flex items-center gap-3 px-4 py-2.5 bg-card border-t border-line">
          <button onClick={() => { if (t >= T_END) setT(0); setPlaying(p => !p); }} className="w-8 h-8 rounded-full bg-ink text-white flex items-center justify-center hover:bg-sig transition-colors flex-shrink-0">
            {playing ? <Pause size={13} fill="white" /> : <Play size={12} fill="white" className="ml-0.5" />}
          </button>
          <input type="range" min={0} max={1000} value={t / T_END * 1000} onChange={ev => { setPlaying(false); setT(+ev.target.value / 1000 * T_END); }}
            className="flex-1 h-1 rounded-full appearance-none bg-line [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-sig [&::-webkit-slider-thumb]:border-[3px] [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:shadow-s1" />
          <span className="font-mono num text-[12.5px] font-medium min-w-[70px] text-right">{fmtScene(t)}</span>
          {/* zoom */}
          <div className="flex items-center gap-1">
            <button onClick={() => setZoom(z => Math.max(0.6, +(z - 0.25).toFixed(2)))} className="w-7 h-7 rounded-md border border-line flex items-center justify-center hover:border-ink-4"><ZoomOut size={13} /></button>
            <span className="font-mono text-[9.5px] text-ink-3 w-8 text-center">{zoom.toFixed(1)}×</span>
            <button onClick={() => setZoom(z => Math.min(3, +(z + 0.25).toFixed(2)))} className="w-7 h-7 rounded-md border border-line flex items-center justify-center hover:border-ink-4"><ZoomIn size={13} /></button>
          </div>
          {(["fix", "fol", "zm"] as Cam[]).map(c => (
            <button key={c} onClick={() => setCam(c)} className={"font-mono text-[9.5px] rounded-full px-2.5 py-1 border transition-colors " + (cam === c ? "bg-ink text-white border-ink" : "border-line text-ink-3 hover:border-ink-4")}>
              {c === "fix" ? "WIDE" : c === "fol" ? "FOLLOW" : "IMPACT"}
            </button>
          ))}
        </div>
      </div>

      <ReconNote view="2D" />

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-3 mt-3 items-start">
        <div className="bg-card border border-line rounded-xl shadow-s1 p-1.5">
          {KM.map(([kt, label, src], i) => {
            const active = (kt as number) <= t && (i === KM.length - 1 || (KM[i + 1][0] as number) > t);
            return (
              <button key={i} onClick={() => { setPlaying(false); setT(kt as number); }} className={"w-full grid grid-cols-[70px_1fr_auto] gap-2.5 items-baseline px-2.5 py-1.5 rounded-lg text-left transition-colors " + (active ? "bg-sig-bg" : "hover:bg-line-2")}>
                <span className="font-mono num text-[10px] text-ink-3">{fmtScene(kt as number)}</span>
                <span className="text-[11.5px]">{label}</span>
                <span className="font-mono text-[9px] text-sig">{src}</span>
              </button>
            );
          })}
        </div>
        <div>
          <div className="bg-card border border-line rounded-xl shadow-s1 p-3.5 min-h-[112px]">
            {sel === "truck" ? (
              <>
                <h4 className="text-[12px] font-semibold mb-1.5">Tractor-trailer — {fmtScene(t)}</h4>
                <Row><>Speed <b className="num">{e.v.toFixed(1)} mph</b> — <S onClick={() => onSource("LSVF-0012")}>ECM §4.1</S></></Row>
                <Row><>Lane position — <S onClick={() => onSource("DPS-CR3-0006")}>CR-3 P1–P4</S></></Row>
                <Row><>Brake {e.b} — <S onClick={() => onSource("LSVF-0013")}>ECM §4.2</S></></Row>
                <Row last><>Witness sequence — <S onClick={() => onSource("DEPO-KW-0025")}>Wu p.25</S></></Row>
              </>
            ) : sel === "car" ? (
              <>
                <h4 className="text-[12px] font-semibold mb-1.5">Honda Accord — {fmtScene(t)}</h4>
                <Row><>Lane 2 throughout — <S onClick={() => onSource("DEPO-KW-0025")}>Wu p.27 · CR-3</S></></Row>
                <Row><>≈58–62 mph — <S onClick={() => onSource("MSC-0007")}>receipt timeline</S></></Row>
                <Row><>First damage: left-rear — <S onClick={() => onSource("DPS-CR3-0006")}>FR→LB pairing</S></></Row>
                <Row last><>Injury vector: left-lateral — <S onClick={() => onSource("SWIFS-0018")}>Autopsy §V</S></></Row>
              </>
            ) : (
              <>
                <h4 className="text-[12px] font-semibold mb-1.5">Position evidence</h4>
                <p className="text-[11.5px] text-ink-3">Click either vehicle — each position resolves to its sources. Use WIDE / FOLLOW / IMPACT and zoom to inspect.</p>
              </>
            )}
          </div>
          <div className="bg-card border border-line rounded-xl shadow-s1 mt-2.5 p-3 text-[11px] leading-relaxed text-ink-2">
            Deposition p.118 places the Accord "20–30 feet" ahead at first sight <S onClick={() => onSource("DEPO-KW-0025")}>→ compare</S>. At recorded speeds, that interval is not compatible with the documented contact point, damage pairing, or final rest positions.
          </div>
        </div>
      </div>
    </div>
  );
}
function Row({ children, last }: { children: React.ReactNode; last?: boolean }) {
  return <div className={"py-1.5 text-[11px] leading-snug " + (last ? "" : "border-b border-line-2")}>{children}</div>;
}
function S({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return <button onClick={onClick} className="font-mono text-[10px] text-sig hover:underline">{children}</button>;
}
