"use client";
import dynamic from "next/dynamic";
import { IMPACT, FT } from "@/lib/scene3d";
import { ReconNote } from "@/lib/store";

const Scene3D = dynamic(() => import("./Scene3D").then(m => m.Scene3D), { ssr: false, loading: () => <div className="rounded-2xl border border-line bg-[#E8E7DF] h-[520px] flex items-center justify-center text-ink-3 text-[13px]">Loading 3D engine…</div> });

export function Reconstruction3D({ onSource, jumpT }: { onSource: (bates: string) => void; jumpT?: number }) {
  const I = IMPACT;
  return (
    <div className="p-[16px_24px]">
      <div className="flex items-baseline gap-3 mb-3 flex-wrap">
        <span className="text-[19px] font-semibold tracking-tightish">Reconstruction — 3D</span>
        
      </div>

      <Scene3D jumpT={jumpT} />

      <ReconNote view="3D" />

      {/* impact physics + measurements */}
      <div className="grid grid-cols-1 lg:grid-cols-[1.3fr_1fr] gap-3 mt-3">
        <div className="bg-card border border-line rounded-xl shadow-s1 p-4">
          <div className="font-mono text-[9px] tracking-[.12em] uppercase text-ink-3 mb-3">Impact analysis — principal contact 14:32:07 (X2)</div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5">
            <Phys big={`${I.vTruckMph}`} unit="mph" label="Tractor speed at impact" src="ECM Δv window" onClick={() => onSource("LSVF-0013")} />
            <Phys big={`${I.dvCarMph.toFixed(0)}`} unit="mph Δv" label="Change in velocity, Accord" src="momentum, mᵀvᵀ/(mᵀ+m꜀)" />
            <Phys big={`${I.accelCarG.toFixed(0)}`} unit="g" label="Peak accel, Accord occupant" src={`v/Δt, Δt=${I.contact}s`} />
            <Phys big={`${I.forceCarTons.toFixed(0)}`} unit="t-force" label="Mean contact force" src="F = mΔv/Δt" />
            <Phys big={`${I.keTruckMJ.toFixed(1)}`} unit="MJ" label="Tractor kinetic energy" src="½mv²" />
            <Phys big={`${(I.massTruck/1000).toFixed(1)}`} unit="t" label="Tractor+trailer mass" src="loaded ~80,000 lb" />
          </div>
          <p className="text-ink-3 text-[11px] mt-3 leading-relaxed">
            A {(I.massTruck/1000).toFixed(1)}-tonne tractor-trailer contacting a {(I.massCar/1000).toFixed(2)}-tonne sedan at {I.vTruckMph} mph imparts a lateral Δv of ~{I.dvCarMph.toFixed(0)} mph over a ~{I.contact}s crush pulse. The resulting occupant loading (~{I.accelCarG.toFixed(0)} g) is consistent with the autopsy's left-lateral injury vector <button onClick={() => onSource("SWIFS-0018")} className="font-mono text-[10px] text-sig hover:underline">→ Autopsy §V</button>, not a frontal mechanism.
          </p>
        </div>

        <div className="bg-card border border-line rounded-xl shadow-s1 p-4">
          <div className="font-mono text-[9px] tracking-[.12em] uppercase text-ink-3 mb-3">Scaled measurements</div>
          <Meas label="Lane width" val="12 ft (3.66 m)" src="CR-3 roadway" onClick={() => onSource("DPS-CR3-0006")} />
          <Meas label="Encroachment into lane 2" val={`${I.encroachFt.toFixed(1)} ft`} src="CR-3 P3" onClick={() => onSource("DPS-CR3-0006")} />
          <Meas label="Braking distance pre-impact" val={`${I.brakingDistFt} ft`} src="ECM ~92 ft/s" onClick={() => onSource("LSVF-0013")} />
          <Meas label="Combined post-impact slide" val={`${I.slideFt} ft`} src="CR-3 FR1/FR2" onClick={() => onSource("DPS-CR3-0006")} />
          <Meas label="Yaw marks origin" val="Lane 3, station +1,267" src="CR-3 P1" onClick={() => onSource("DPS-CR3-0006")} last />
          <div className="mt-3 pt-3 border-t border-line-2 font-mono text-[9.5px] text-ink-3 leading-relaxed">
            Every position and dimension resolves to a document. No geometry is inferred beyond interpolation between measured stations.
          </div>
        </div>
      </div>
    </div>
  );
}

function Phys({ big, unit, label, src, onClick }: { big: string; unit: string; label: string; src: string; onClick?: () => void }) {
  return (
    <div className="bg-paper rounded-lg p-3">
      <div className="font-semibold tracking-display num text-[22px] leading-none">{big}<span className="text-[10px] font-normal text-ink-3 ml-1">{unit}</span></div>
      <div className="text-[10.5px] text-ink-2 mt-1.5 leading-tight">{label}</div>
      <button onClick={onClick} className={"font-mono text-[8.5px] mt-1 " + (onClick ? "text-sig hover:underline" : "text-ink-4")}>{src}</button>
    </div>
  );
}
function Meas({ label, val, src, onClick, last }: { label: string; val: string; src: string; onClick?: () => void; last?: boolean }) {
  return (
    <div className={"flex items-baseline justify-between gap-2 py-2 " + (last ? "" : "border-b border-line-2")}>
      <span className="text-[11.5px] text-ink-2">{label}</span>
      <span className="text-right"><span className="font-mono num text-[11.5px] font-medium">{val}</span><button onClick={onClick} className="block font-mono text-[8.5px] text-sig hover:underline">{src}</button></span>
    </div>
  );
}
