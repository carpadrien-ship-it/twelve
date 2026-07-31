"use client";
import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { LIVE, API_BASE, api, setToken } from "@/lib/api";

export function Login({ onLogin, onSample, onSecurity }: { onLogin: () => void; onSample?: () => void; onSecurity?: () => void }) {
  const [boot, setBoot] = useState(true);
  const [email, setEmail] = useState(LIVE ? "" : "h.rocha@halerocha.com");
  const [pw, setPw] = useState(LIVE ? "" : "••••••••••");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { const tm = setTimeout(() => setBoot(false), 2600); return () => clearTimeout(tm); }, []);

  // In live mode, start the backend OAuth flow; the callback returns here with
  // ?token=<jwt> (see app/page.tsx). In demo mode, sign-in is instant.
  const doGoogle = () => {
    if (!LIVE) return onLogin();
    window.location.href = `${API_BASE}/auth/oauth/google/login`;
  };

  // In demo mode, sign-in is instant. In live mode, hit the backend; if the
  // account doesn't exist yet, fall back to signup (firm name = email domain).
  const doLogin = async () => {
    if (!LIVE) return onLogin();
    setErr(null); setBusy(true);
    try {
      let tok;
      try { tok = await api.login(email, pw); }
      catch { tok = await api.signup(email.split("@")[1] || "My Firm", email, pw); }
      setToken(tok.access_token);
      onLogin();
    } catch (e: any) {
      setErr(e.message || "Sign-in failed");
    } finally { setBusy(false); }
  };

  return (
    <div className="h-screen w-screen relative overflow-hidden bg-paper">
      <AnimatePresence>
        {boot && (
          <motion.div key="boot" exit={{ opacity: 0 }} transition={{ duration: .5 }}
            className="absolute inset-0 z-50 flex items-center justify-center" style={{ background: "linear-gradient(160deg,#0B1329,#0A1633 60%,#12224E)" }}>
            <motion.div initial={{ opacity: 0, scale: .8 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: .9, ease: [.16,1,.3,1] }} className="flex items-center gap-5">
              <motion.svg width="104" height="90" viewBox="0 0 46 40" initial="hidden" animate="show" style={{ filter: "drop-shadow(0 8px 40px rgba(43,72,255,.45))" }}>
                {[
                  { x: 0, y: 0, w: 16, h: 40 },
                  { x: 22, y: 0, w: 24, h: 17 },
                  { x: 22, y: 23, w: 24, h: 17 },
                ].map((r, i) => (
                  <motion.rect key={i} x={r.x} y={r.y} width={r.w} height={r.h} rx={2.5} fill="#F4F6FB"
                    initial={{ opacity: 0, y: 16, scale: .6 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay: .25 + i * .18, duration: .6, ease: [.16,1,.3,1] }} />
                ))}
              </motion.svg>
              <motion.span initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: .9, duration: .6 }} className="text-paper font-semibold text-[54px] tracking-tightish">twelve</motion.span>
            </motion.div>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.5, duration: .5 }} className="absolute bottom-[30%] flex flex-col items-center gap-3">
              <div className="font-mono text-[10px] tracking-[.34em] uppercase text-[#7C87A6]">Case intelligence</div>
              <motion.div initial={{ width: 0 }} animate={{ width: 200 }} transition={{ delay: .5, duration: 1.4, ease: "easeInOut" }} className="h-[2px] bg-gradient-to-r from-transparent via-[#2B48FF] to-transparent rounded-full" />
            </motion.div>
            {/* subtle radial pulse */}
            <motion.div initial={{ scale: 0, opacity: .5 }} animate={{ scale: 4, opacity: 0 }} transition={{ delay: .4, duration: 1.8, ease: "easeOut" }} className="absolute w-[260px] h-[260px] rounded-full border border-[#2B48FF]/40" />
          </motion.div>
        )}
      </AnimatePresence>

      <div className="h-full w-full flex">
        <div className="flex-1 flex flex-col items-center justify-center px-6">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: boot ? 0 : 1, y: boot ? 10 : 0 }} transition={{ duration: .4, delay: boot ? 0 : .1 }} className="w-full max-w-[360px]">
            <div className="flex items-center gap-2 mb-8">
              <svg width="24" height="21" viewBox="0 0 46 40"><rect width="16" height="40" rx="2.5" fill="#0A1633" /><rect x="22" width="24" height="17" rx="2.5" fill="#0A1633" /><rect x="22" y="23" width="24" height="17" rx="2.5" fill="#0A1633" /></svg>
              <span className="font-semibold text-[17px] tracking-tightish">twelve</span>
            </div>
            <h1 className="text-[22px] font-semibold tracking-tightish">Sign in</h1>
            <p className="text-ink-3 text-[13px] mt-1 mb-7">Case intelligence for litigation teams.</p>
            <button onClick={doGoogle} className="w-full flex items-center justify-center gap-2.5 border border-line bg-card rounded-lg py-2.5 text-[13.5px] font-medium hover:border-ink-4 transition-colors">
              <svg width="16" height="16" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.84 14.1a6.6 6.6 0 0 1 0-4.2V7.06H2.18a11 11 0 0 0 0 9.88l3.66-2.84z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.3 9.14 5.38 12 5.38z"/></svg>
              Continue with Google
            </button>
            <div className="flex items-center gap-3 my-5 text-ink-4 text-[11px]"><span className="flex-1 h-px bg-line" />or<span className="flex-1 h-px bg-line" /></div>
            <label className="block text-[11px] font-medium text-ink-3 mb-1.5">Work email</label>
            <input value={email} onChange={e => setEmail(e.target.value)} className="w-full border border-line bg-card rounded-lg px-3 py-2.5 text-[13.5px] outline-none focus:border-sig focus:ring-2 focus:ring-sig-bg mb-3.5" />
            <label className="block text-[11px] font-medium text-ink-3 mb-1.5">Password</label>
            <input type="password" value={pw} onChange={e => setPw(e.target.value)} className="w-full border border-line bg-card rounded-lg px-3 py-2.5 text-[13.5px] outline-none focus:border-sig focus:ring-2 focus:ring-sig-bg mb-5" />
            <button onClick={doLogin} disabled={busy} className="w-full bg-ink text-white rounded-lg py-2.5 text-[13.5px] font-semibold hover:bg-ink/90 transition-colors disabled:opacity-60">{busy ? "Signing in…" : "Sign in"}</button>{err && <p className="text-bad text-[11px] mt-2 text-center">{err}</p>}
            {onSample && <button onClick={onSample} className="w-full mt-3 border border-line bg-card rounded-lg py-2.5 text-[13px] font-medium hover:border-sig hover:text-sig transition-colors">View a sample case →</button>}
            <p className="text-center text-ink-4 text-[11px] mt-5">
              SOC 2 Type II · encrypted at rest · zero-retention API
              {onSecurity && <> · <button onClick={onSecurity} className="underline hover:text-ink">Security</button></>}
            </p>
          </motion.div>
        </div>
        {/* right brand panel — no marketing metrics */}
        <div className="hidden lg:flex flex-1 flex-col justify-between p-12 text-paper relative overflow-hidden" style={{ background: "linear-gradient(155deg,#0B1329,#0A1633 55%,#12224E)" }}>
          <div className="font-mono text-[10px] tracking-[.18em] text-[#7C87A6] uppercase">Every fact, sourced.</div>
          <div className="max-w-[440px]">
            <div className="text-[27px] font-semibold tracking-tightish leading-tight">The record, reconstructed — and traceable to the page.</div>
            <div className="text-[#A9B1C7] text-[13.5px] mt-4 leading-relaxed">Twelve rebuilds the case in three dimensions, scores every hypothesis against the evidence, and links each fact to its source. Deterministic, never generative.</div>
          </div>
          <div className="font-mono text-[9px] text-[#5C6685]">© 2026 Twelve · Attorney work product</div>
        </div>
      </div>
    </div>
  );
}
