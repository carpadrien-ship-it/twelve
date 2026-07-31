"use client";
import { useEffect, useState } from "react";
import { api, QuoteOut } from "@/lib/api";

export function Paywall({ caseId, onUnlocked, onCancel }: { caseId: string; onUnlocked: () => void; onCancel: () => void }) {
  const [q, setQ] = useState<QuoteOut | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { api.quote(caseId).then(setQ).catch(e => setErr(e.message)); }, [caseId]);

  const pay = async () => {
    setBusy(true); setErr(null);
    try {
      const out = await api.checkout(caseId);
      if (out.already_paid || out.unlocked) return onUnlocked();
      if (out.checkout_url) { window.location.href = out.checkout_url; return; }
      onUnlocked();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  const usd = (c: number) => "$" + (c / 100).toLocaleString("en-US");

  return (
    <div className="max-w-[440px] mx-auto p-[64px_26px] text-center">
      <div className="text-[22px] font-semibold tracking-tightish mb-1">Unlock this case</div>
      <p className="text-ink-3 text-[13px] mb-6">Full analysis is ready. Unlock to open the timeline, reconstruction, hypotheses and report.</p>

      <div className="bg-card border border-line rounded-2xl p-6 shadow-s1 text-left">
        {err && <div className="text-bad text-[12px] mb-3">{err}</div>}
        {!q ? <div className="text-ink-3 text-[13px]">Loading price…</div> : (
          <>
            <div className="flex justify-between items-baseline mb-2">
              <span className="text-[13px] text-ink-2 capitalize">{q.tier} case</span>
              <span className="font-mono num text-[11px] text-ink-3">{q.pages.toLocaleString("en-US")} pages</span>
            </div>
            {q.discount_pct > 0 && (
              <div className="flex justify-between text-[12px] text-ink-3 mb-1">
                <span>Loyalty discount</span><span className="text-ok">−{q.discount_pct}%</span>
              </div>
            )}
            <div className="flex justify-between items-baseline border-t border-line-2 pt-3 mt-3">
              <span className="text-[14px] font-semibold">Total</span>
              <span className="text-[22px] font-semibold tracking-display num">{usd(q.final_cents)}</span>
            </div>
            {q.discount_pct > 0 && (
              <div className="text-right font-mono text-[10px] text-ink-4 line-through">{usd(q.base_cents)}</div>
            )}
            <button onClick={pay} disabled={busy}
              className="w-full mt-5 bg-ink text-white rounded-lg py-2.5 text-[13.5px] font-semibold hover:bg-sig transition-colors disabled:opacity-60">
              {busy ? "Redirecting…" : q.paid ? "Open case" : "Pay & unlock"}
            </button>
            <button onClick={onCancel} className="w-full mt-2 text-[12px] text-ink-3 py-1">Back to cases</button>
          </>
        )}
      </div>
      <p className="font-mono text-[10px] text-ink-4 mt-4">Per-case pricing · reuse discounts apply automatically</p>
    </div>
  );
}
