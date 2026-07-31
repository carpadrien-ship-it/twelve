// Thin typed client for the Twelve backend. All calls attach the JWT.
// Base URL comes from NEXT_PUBLIC_API_URL; when unset, the app runs in demo
// mode (hardcoded golden dataset) and this client is never called.

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || "";
export const LIVE = !!API_BASE;

const TOKEN_KEY = "twelve_token";

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}
export function setToken(t: string | null) {
  if (typeof window === "undefined") return;
  if (t) window.localStorage.setItem(TOKEN_KEY, t);
  else window.localStorage.removeItem(TOKEN_KEY);
}

async function req<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { ...(opts.headers as any) };
  const tok = getToken();
  if (tok) headers["Authorization"] = `Bearer ${tok}`;
  if (opts.body && !(opts.body instanceof FormData)) headers["Content-Type"] = "application/json";
  const res = await fetch(`${API_BASE}${path}`, { ...opts, headers });
  if (!res.ok) {
    let detail = res.statusText;
    try { detail = (await res.json()).detail ?? detail; } catch {}
    throw new Error(`${res.status}: ${detail}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

// ---- auth ----
export interface TokenOut { access_token: string; token_type: string; }
export const api = {
  signup: (firm_name: string, email: string, password: string) =>
    req<TokenOut>("/auth/signup", { method: "POST", body: JSON.stringify({ firm_name, email, password }) }),
  login: (email: string, password: string) =>
    req<TokenOut>("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),

  // ---- cases ----
  listCases: () => req<CaseOut[]>("/cases"),
  createCase: (name: string, case_type = "trucking") =>
    req<CaseOut>("/cases", { method: "POST", body: JSON.stringify({ name, case_type }) }),
  getCase: (id: string) => req<CaseOut>(`/cases/${id}`),
  uploadDocuments: (id: string, files: File[]) => {
    const fd = new FormData();
    files.forEach(f => fd.append("files", f));
    return req<DocumentOut[]>(`/cases/${id}/documents`, { method: "POST", body: fd });
  },
  startExtraction: (id: string) => req<CaseOut>(`/cases/${id}/extract`, { method: "POST" }),
  getResult: (id: string) => req<CaseResultOut>(`/cases/${id}/result`),
  retryDoc: (caseId: string, docId: string) =>
    req<DocumentOut>(`/cases/${caseId}/documents/${docId}/retry`, { method: "POST" }),
  // billing
  quote: (id: string) => req<QuoteOut>(`/billing/cases/${id}/quote`),
  checkout: (id: string) => req<CheckoutOut>(`/billing/cases/${id}/checkout`, { method: "POST" }),
  // data protection (R)
  deleteCase: (id: string) => req<{ deleted: boolean }>(`/cases/${id}`, { method: "DELETE" }),
  accessLog: (id: string) => req<AccessLogRow[]>(`/cases/${id}/access-log`),
  // public sandbox (V) — no auth
  sampleCase: () => req<CaseResultOut & { readonly: boolean }>(`/public/sample-case`),
  // server-side report PDF (O)
  reportPdf: async (id: string): Promise<Blob> => {
    const headers: Record<string, string> = {};
    const tok = getToken(); if (tok) headers["Authorization"] = `Bearer ${tok}`;
    const res = await fetch(`${API_BASE}/cases/${id}/report.pdf`, { headers });
    if (!res.ok) throw new Error(`${res.status}`);
    return res.blob();
  },
  addDocuments: (id: string, files: File[]) => {
    const fd = new FormData(); files.forEach(f => fd.append("files", f));
    return req<CaseOut>(`/cases/${id}/add-documents`, { method: "POST", body: fd });
  },
};

export interface AccessLogRow { at: string; user: string; action: string; detail?: string | null; ip?: string | null; }

export interface QuoteOut {
  case_id: string; paid: boolean; pages: number; tier: "standard" | "complex";
  base_cents: number; discount_pct: number; final_cents: number;
}
export interface CheckoutOut {
  checkout_url?: string | null; unlocked?: boolean; already_paid?: boolean;
  price?: { final_cents: number; tier: string; pages: number; discount_pct: number };
  session_id?: string;
}

// ---- backend response shapes ----
export interface DocumentOut {
  id: string; filename: string; doc_kind: string; pages: number; status: string; error?: string | null;
}
export interface CaseOut {
  id: string; name: string; case_type: string; status: string; progress: number;
  error?: string | null; documents: DocumentOut[]; created_at: string;
}
export interface CaseResultOut { id: string; status: string; result: ExtractionResultJson | null; }

// ---- extraction result (from twelve_extract, model_dump json) ----
export interface CitationJson { doc_id: string; doc_kind: string; bates: string; page: number; excerpt: string; span?: { start: number; end: number } | null; }
export interface TemporalJson { kind: "timestamp" | "window" | "timeless"; at?: string | null; start?: string | null; end?: string | null; label?: string | null; }
export interface EntityRefJson { id: string; kind: string; mention: string; }
export interface FactJson {
  id: string; text: string; type: string; status: "documented" | "inference" | "disputed";
  citation: CitationJson; temporal: TemporalJson; entities: EntityRefJson[];
  confidence: number; extractor: string; verified: boolean; supports: string[];
}
export interface EntityJson { id: string; kind: string; canonical: string; aliases: string[]; }
export interface ContradictionJson { id: string; fact_a: string; fact_b: string; rationale: string; open: boolean; }
export interface RejectedJson { raw: any; reason: string; stage: string; }
export interface ExtractionResultJson {
  summary: Record<string, number>;
  facts: FactJson[];
  entities: EntityJson[];
  contradictions: ContradictionJson[];
  rejected: RejectedJson[];
  telemetry: { tokens_in: number; tokens_out: number };
}
