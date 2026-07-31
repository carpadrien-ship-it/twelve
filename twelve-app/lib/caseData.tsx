"use client";
// Single source of truth the UI reads for the ACTIVE case. In demo mode it serves
// the hardcoded golden dataset (Martinez). In live mode it serves the adapted
// backend ExtractionResult. Components call useCaseData() instead of importing
// FACTS/CONTRADICTIONS directly, so nothing else has to know which mode is on.

import { createContext, useContext, useState, useCallback, ReactNode } from "react";
import { Fact, Contradiction } from "@/lib/types";
import { FACTS as DEMO_FACTS } from "@/lib/facts";
import { CONTRADICTIONS as DEMO_CONTRAS } from "@/lib/data";
import { LIVE, api } from "@/lib/api";
import { adaptResult, AdaptedCase } from "@/lib/adapt";

interface CaseData {
  live: boolean;
  loading: boolean;
  locked: boolean;              // result gated behind payment (402)
  activeCaseId: string | null;
  facts: Fact[];
  contradictions: Contradiction[];
  docIndex: { id: number; docId: string; code: string; name: string; pages: string }[];
  summary: Record<string, number>;
  loadCase: (caseId: string) => Promise<void>;
  loadSample: () => Promise<void>;
  readonly: boolean;
  reset: () => void;
}

const DEMO: Omit<CaseData, "live" | "loading" | "locked" | "activeCaseId" | "readonly" | "loadCase" | "loadSample" | "reset"> = {
  facts: DEMO_FACTS,
  contradictions: DEMO_CONTRAS,
  docIndex: [],
  summary: { facts: DEMO_FACTS.length, contradictions: DEMO_CONTRAS.length },
};

const Ctx = createContext<CaseData | null>(null);
export function useCaseData(): CaseData {
  const c = useContext(Ctx);
  // Safe default so components used outside a provider (or in demo) still work.
  if (!c) return { ...DEMO, live: false, loading: false, locked: false, activeCaseId: null, readonly: false, loadCase: async () => {}, loadSample: async () => {}, reset: () => {} };
  return c;
}

export function CaseDataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AdaptedCase | null>(null);
  const [loading, setLoading] = useState(false);
  const [locked, setLocked] = useState(false);
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null);
  const [readonly, setReadonly] = useState(false);

  const loadCase = useCallback(async (caseId: string) => {
    if (!LIVE) return;               // demo mode: keep golden set
    setLoading(true); setLocked(false); setReadonly(false); setActiveCaseId(caseId);
    try {
      const r = await api.getResult(caseId);
      if (r.result) setData(adaptResult(r.result));
    } catch (e: any) {
      if (String(e.message).startsWith("402")) { setLocked(true); }
      else throw e;
    } finally {
      setLoading(false);
    }
  }, []);

  // public sandbox (V): load the read-only sample case, no auth needed
  const loadSample = useCallback(async () => {
    if (!LIVE) { setReadonly(true); setActiveCaseId("sample"); return; }  // demo golden set is the sample
    setLoading(true); setLocked(false); setReadonly(true); setActiveCaseId("sample");
    try {
      const r = await api.sampleCase();
      if (r.result) setData(adaptResult(r.result));
    } finally { setLoading(false); }
  }, []);

  const reset = useCallback(() => { setData(null); setLocked(false); setReadonly(false); setActiveCaseId(null); }, []);

  const value: CaseData = {
    live: LIVE,
    loading,
    locked,
    activeCaseId,
    readonly,
    facts: data?.facts ?? DEMO.facts,
    contradictions: data?.contradictions ?? DEMO.contradictions,
    docIndex: data?.docIndex ?? DEMO.docIndex,
    summary: data?.summary ?? DEMO.summary,
    loadCase,
    loadSample,
    reset,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
