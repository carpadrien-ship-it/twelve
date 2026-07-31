"use client";
import { PLAN, USER, ROI, CASE } from "@/lib/ui";
import { Counter } from "./Counter";
import { Building2, CreditCard, Users, Check } from "lucide-react";

export function Profile() {
  const casesLeft = PLAN.casesIncluded - PLAN.casesUsed;
  const pct = (PLAN.casesUsed / PLAN.casesIncluded) * 100;
  return (
    <div className="max-w-[820px] mx-auto p-[40px_26px]">
      <div className="flex items-center gap-4 mb-8">
        <div className="w-14 h-14 rounded-full bg-ink text-white flex items-center justify-center text-[18px] font-semibold">{USER.initials}</div>
        <div>
          <div className="text-[20px] font-semibold tracking-tightish">{USER.name}</div>
          <div className="text-ink-3 text-[12.5px]">{USER.role} · {USER.email}</div>
        </div>
        <span className="ml-auto font-mono text-[9px] uppercase tracking-wide px-2.5 py-1 rounded-full bg-ok-bg text-ok">Active</span>
      </div>

      {/* usage */}
      <Section icon={<CreditCard size={14} strokeWidth={1.75} />} title="Plan & usage">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Metric big={<Counter to={PLAN.casesUsed} format={false} />} label="Cases used" />
          <Metric big={<Counter to={casesLeft} format={false} />} label="Cases remaining" />
          <Metric big={<span>{PLAN.seatsUsed}/{PLAN.seats}</span>} label="Seats" />
          <Metric big={PLAN.name} label="Plan" small />
        </div>
        <div className="mt-4">
          <div className="flex justify-between text-[11px] text-ink-3 mb-1.5"><span>{PLAN.casesUsed} of {PLAN.casesIncluded} cases this term</span><span>Renews {PLAN.renews}</span></div>
          <div className="h-2 rounded-full bg-line-2 overflow-hidden"><div className="h-full rounded-full bg-sig" style={{ width: `${pct}%` }} /></div>
        </div>
      </Section>

      {/* ROI cumulative */}
      <Section icon={<Building2 size={14} strokeWidth={1.75} />} title="Return on investment — to date">
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <Metric big={<><Counter to={ROI.paralegalHours} format={false} /> h</>} label="Paralegal hours saved" />
          <Metric big={<>$<Counter to={ROI.netSaved} /></>} label="Net saved vs. manual" />
          <Metric big={<>{ROI.multiple}×</>} label="Cost multiple" />
        </div>
        <p className="text-ink-3 text-[11.5px] mt-3 leading-relaxed">
          Per case, Twelve replaces ~{ROI.paralegalHours} h of paralegal review (${ROI.paralegalDollars.toLocaleString("en-US")}) plus a typical ${ROI.reconstructionistCost.toLocaleString("en-US")} reconstruction engagement — ${ROI.manualTotal.toLocaleString("en-US")} of manual cost — at ${ROI.twelvePrice.toLocaleString("en-US")}.
        </p>
      </Section>

      {/* team */}
      <Section icon={<Users size={14} strokeWidth={1.75} />} title={`Members · ${CASE.firm}`}>
        <div className="divide-y divide-line-2">
          {PLAN.members.map(m => (
            <div key={m.initials} className="flex items-center gap-3 py-2.5">
              <div className="w-8 h-8 rounded-full bg-paper-2 border border-line flex items-center justify-center text-[11px] font-semibold">{m.initials}</div>
              <div><div className="text-[13px] font-medium">{m.name}{m.you && <span className="text-ink-4 font-normal"> · you</span>}</div><div className="text-ink-3 text-[11px]">{m.role}</div></div>
              {m.you && <Check size={15} className="ml-auto text-ok" />}
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}

function Section({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="bg-card border border-line rounded-2xl shadow-s1 p-5 mb-4">
      <div className="flex items-center gap-2 text-ink-3 mb-4"><span className="text-ink-4">{icon}</span><span className="font-mono text-[9px] tracking-[.12em] uppercase">{title}</span></div>
      {children}
    </div>
  );
}
function Metric({ big, label, small }: { big: React.ReactNode; label: string; small?: boolean }) {
  return (
    <div className="bg-paper rounded-xl p-3.5">
      <div className={"font-semibold tracking-display num " + (small ? "text-[15px] pt-1" : "text-[24px]")}>{big}</div>
      <div className="font-mono text-[8.5px] tracking-[.1em] uppercase text-ink-3 mt-1">{label}</div>
    </div>
  );
}
