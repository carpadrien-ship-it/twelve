export type FactStatus = "documented" | "inference" | "disputed";
export type Phase = "before" | "day" | "crash" | "after";

export interface Fact {
  id: string;
  phase: Phase;
  time: string;
  minute?: number;   // for "day" axis (minutes from 00:00)
  sec?: number;      // for "crash" axis (seconds from 14:31:54)
  status: FactStatus;
  text: string;
  doc: string;
  docId: number;
  bates: string;
  page: string;
  excerpt: string;
  highlight: string;
  confidence: number;    // 0..1
  extractor: string;     // audit trail
  verified: boolean;
  sceneTime?: number;
}

export interface Hypothesis {
  key: string;
  lead: boolean;
  title: string;
  pct: number;
  value: string;
  supporting: string[];
  against: string[];
  note: string;
}

export interface Contradiction {
  id: string;
  open: boolean;
  title: string;
  a: [string, string];
  b: [string, string];
  resolution: string | null;
}

export interface MissingItem {
  id: string;
  title: string;
  body: string;
  tag: string;
  tone: "vio" | "warn" | "mut";
}

export interface DocItem {
  id: number;
  code: string;
  name: string;
  pages: string;
  note: string;
}

export interface Keyframe { t: number; s: number; l: number; r: number; }
