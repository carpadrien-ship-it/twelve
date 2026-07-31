"use client";
import { AlertTriangle, HelpCircle, Target, ArrowRight, ShieldAlert, ScrollText, Scale } from "lucide-react";
import { useCaseData } from "@/lib/caseData";

export function Overview({ onNav }: { onNav: (v: string) => void; onReveal?: () => void }) {
  const { live, readonly, facts, contradictions, summary } = useCaseData();

  // For a real uploaded case (live, not the Martinez sample) we don't have the
  // hand-authored brief — render a generic, data-driven synthesis from the facts.
  if (live && !readonly) {
    const verified = facts.filter(f => f.verified).length;
    return (
      <div className="p-[26px_28px] max-w-[860px] mx-auto">
        <div className="font-mono text-[10px] tracking-[.12em] uppercase text-ink-3 mb-1">Case overview</div>
        <h1 className="text-[22px] font-semibold tracking-tightish">Analysis summary</h1>
        <p className="text-ink-3 text-[13px] mt-2 leading-relaxed max-w-[700px]">
          A synthesis of the record. Every fact below is linked to a verbatim excerpt on its source page; ungrounded claims were rejected. Open any view to see the sourcing.
        </p>
        <Block>
          <SecHead Icon={Scale} tone="text-ink-3" title="At a glance" />
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
            <Fact k="Facts extracted" v={`${summary.facts ?? facts.length}`} />
            <Fact k="Source-verified" v={`${verified}`} />
            <Fact k="Contradictions" v={`${contradictions.length}`} />
            <Fact k="Documents" v={`${summary.pages_processed ?? "—"} pages`} />
          </div>
        </Block>
        <Block>
          <SecHead Icon={AlertTriangle} tone="text-bad" title="Contradictions in the record" />
          {contradictions.length === 0 ? (
            <p className="text-ink-3 text-[12.5px]">No direct contradictions detected in the current record.</p>
          ) : (
            <div className="space-y-2">
              {contradictions.slice(0, 5).map(c => (
                <button key={c.id} onClick={() => onNav("contradictions")} className="block w-full text-left text-[12.5px] text-ink-2 hover:text-ink border-b border-line-2 pb-2">
                  <span className="font-mono text-[10px] text-bad mr-2">{c.id}</span>{c.title}
                </button>
              ))}
            </div>
          )}
        </Block>
        <div className="grid grid-cols-2 gap-3 mt-3">
          <NavCard Icon={ScrollText} title="Timeline" desc="Every fact, sourced and dated" onClick={() => onNav("timeline")} />
          <NavCard Icon={Target} title="Hypotheses" desc="Weighted readings of the record" onClick={() => onNav("hypotheses")} />
        </div>
      </div>
    );
  }

  return (
    <div className="p-[26px_28px] max-w-[860px] mx-auto">
      <div className="font-mono text-[10px] tracking-[.12em] uppercase text-ink-3 mb-1">Case brief · Martinez v. Apex Freight Lines</div>
      <h1 className="text-[22px] font-semibold tracking-tightish">What this case turns on</h1>
      <p className="text-ink-3 text-[13px] mt-2 leading-relaxed max-w-[700px]">
        A synthesis of the full record for the litigation team: the sequence the evidence supports, what is genuinely in dispute, where the exposure lies, and what still needs to be closed. Every line below opens to its sourced view.
      </p>

      {/* at a glance */}
      <Block>
        <SecHead Icon={Scale} tone="text-ink-3" title="At a glance" />
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
          <Fact k="Matter" v="Wrongful death — single fatality" />
          <Fact k="Decedent" v="Miguel Martinez, driver of the Accord" />
          <Fact k="Where" v="I-45 NB, Dallas County, MM 142" />
          <Fact k="When" v="March 17, 2025 · 14:31 CDT" />
          <Fact k="Vehicles" v="Apex tractor-trailer #4417 · Honda Accord" />
          <Fact k="Posture" v="Carrier denies liability" />
          <Fact k="Record" v="5,714 pages · 21 documents · 247 indexed facts" />
          <Fact k="Governing rule" v="Texas proportionate responsibility (51% bar)" />
          <Fact k="Venue" v="District Court, Dallas County" />
        </div>
      </Block>

      {/* the core reading */}
      <Block>
        <SecHead Icon={Target} tone="text-sig" title="The sequence the evidence supports" />
        <p className="text-[13px] leading-[1.75] text-ink-2">
          Fourteen months before the collision, the right-front brake chamber on the Apex tractor was replaced with a mismatched long-stroke unit while the left stayed standard — a configuration the carrier's own training material warns can pull a vehicle under braking. The driver reported that pull in writing three times in the four weeks before the crash; each report was closed as "monitor," and the diagnostic step the carrier's maintenance policy required was never opened.
        </p>
        <p className="text-[13px] leading-[1.75] text-ink-2 mt-3">
          On March 17, under braking, the tractor pulled toward the shoulder, was over-corrected back across the lane line, and its left flank struck the rear-right quarter of Martinez's Accord travelling in the adjacent lane. The vehicle came to rest after a leftward rotation consistent with that contact.
        </p>
        <p className="text-[13px] leading-[1.75] text-ink-2 mt-3">
          This sequence was <b>never pleaded</b>. The police report instead assigned a contributing factor to Martinez — a conclusion the report's own measurements do not support. The distance between those two accounts is the case.
        </p>
        <div className="flex flex-wrap gap-2 mt-3.5">
          <Chip onClick={() => onNav("timeline")}>Walk the timeline</Chip>
          <Chip onClick={() => onNav("scene")}>Open the reconstruction</Chip>
          <Chip onClick={() => onNav("documents")}>Go to the documents</Chip>
        </div>
      </Block>

      {/* stakes */}
      <Block>
        <SecHead Icon={ShieldAlert} tone="text-warn" title="Why it matters — the exposure" />
        <ul className="space-y-2.5">
          <Li><b>Two readings, opposite outcomes.</b> The strongest reading of the record opens a gross-negligence path with materially higher exposure; the police-report theory, if it stands, bars recovery under the state's proportionate-responsibility rule.</Li>
          <Li><b>A documented, ignored warning.</b> The maintenance history and the carrier's own written policy are the difference between ordinary negligence and a conscious-disregard argument — the pivot on which punitive exposure depends.</Li>
          <Li><b>The physical evidence stands on its own.</b> Contact geometry, the origin of the yaw marks, and the autopsy's injury vector each point the same direction, independently of any witness — which insulates the theory from credibility fights.</Li>
        </ul>
      </Block>

      {/* open questions */}
      <Block>
        <SecHead Icon={HelpCircle} tone="text-sig" title="Live disputes to resolve" />
        <ul className="space-y-2.5">
          <Li onClick={() => onNav("contradictions")}>Which vehicle changed lanes — the driver's account against the physical marks and the second eyewitness.</Li>
          <Li onClick={() => onNav("contradictions")}>The braking account under oath against the ECM record, which shows a release the driver denies.</Li>
          <Li onClick={() => onNav("scene")}>Whether the reconstructed geometry can be reconciled with the following distances the driver swore to.</Li>
        </ul>
      </Block>

      {/* doubts / gaps */}
      <Block last>
        <SecHead Icon={AlertTriangle} tone="text-bad" title="Doubts & gaps to close" />
        <ul className="space-y-2.5">
          <Li onClick={() => onNav("missing")}>A daily inspection report from one week pre-crash is referenced but was never produced — a potential spoliation / preservation issue.</Li>
          <Li onClick={() => onNav("missing")}>An unexplained gap in the electronic log the morning of the crash leaves the driving day understated against the hours-of-service limit.</Li>
          <Li onClick={() => onNav("scene")}>The magnitude of the brake-induced pull is not yet quantified; a physical inspection of the chamber would convert a strong inference into a measured fact.</Li>
          <Li onClick={() => onNav("contradictions")}>Two eyewitness accounts diverge on lane position; the physical marks favor one, but the conflict is live until resolved on the record.</Li>
        </ul>
      </Block>
    </div>
  );
}

function SecHead({ Icon, tone, title }: { Icon: any; tone: string; title: string }) {
  return <div className="flex items-center gap-2 mb-3"><Icon size={15} className={tone} /><h2 className="text-[14px] font-semibold tracking-tightish">{title}</h2></div>;
}
function Block({ children, last }: { children: React.ReactNode; last?: boolean }) {
  return <div className="bg-card border border-line rounded-2xl shadow-s1 p-5 mt-4">{children}</div>;
}
function Chip({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return <button onClick={onClick} className="inline-flex items-center gap-1 text-[11.5px] font-medium px-2.5 py-1.5 rounded-lg border border-line bg-paper hover:border-sig hover:text-sig transition-colors">{children}<ArrowRight size={12} /></button>;
}
function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div className="bg-paper border border-line rounded-lg p-2.5">
      <div className="font-mono text-[8.5px] uppercase tracking-[.11em] text-ink-3 mb-0.5">{k}</div>
      <div className="text-[11.5px] leading-snug text-ink-2">{v}</div>
    </div>
  );
}
function Li({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) {
  return (
    <li className={"flex gap-2.5 text-[12.5px] leading-[1.6] text-ink-2 " + (onClick ? "cursor-pointer group" : "")} onClick={onClick}>
      <span className="mt-[7px] w-1.5 h-1.5 rounded-full bg-ink-5 flex-shrink-0 group-hover:bg-sig" />
      <span className={onClick ? "group-hover:text-ink" : ""}>{children}{onClick && <ArrowRight size={12} className="inline ml-1 -mt-0.5 text-ink-5 group-hover:text-sig" />}</span>
    </li>
  );
}

function NavCard({ Icon, title, desc, onClick }: { Icon: any; title: string; desc: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="text-left p-4 rounded-xl bg-card border border-line hover:border-sig hover:shadow-s2 transition-all group">
      <Icon size={16} className="text-ink-3 group-hover:text-sig" strokeWidth={1.75} />
      <div className="text-[13px] font-semibold mt-2 tracking-tightish">{title}</div>
      <div className="text-[11.5px] text-ink-3 mt-0.5">{desc}</div>
    </button>
  );
}
