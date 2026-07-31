import { FactStatus } from "./types";

export const statusMeta: Record<FactStatus, { dot: string; chip: string; label: string; bar: string }> = {
  documented: { dot: "bg-ok", chip: "bg-ok-bg text-ok", label: "documented", bar: "#0E7A4B" },
  inference:  { dot: "bg-warn", chip: "bg-warn-bg text-warn", label: "inference", bar: "#B0620A" },
  disputed:   { dot: "bg-bad", chip: "bg-bad-bg text-bad", label: "disputed", bar: "#C02626" },
};

export function fmtScene(t: number): string {
  const base = new Date(2025, 2, 17, 14, 31, 54).getTime();
  const d = new Date(base + t * 1000);
  return "14:" + String(d.getMinutes()).padStart(2, "0") + ":" + String(d.getSeconds()).padStart(2, "0");
}

export const CASE = {
  name: "Martinez v. Apex Freight Lines",
  no: "DC-25-04471",
  court: "162nd District Court, Dallas County",
  type: "Trucking · Wrongful death",
  pages: 5714,
  docs: 21,
  factsTotal: 247,
  contradictions: 8,
  hypotheses: 4,
  missing: 4,
  processing: "2 h 14 m",
  firm: "Hale & Rocha LLP",
};

// ROI model — vs. traditional manual reconstruction + paralegal review
export const ROI = {
  paralegalHours: 340,          // hours saved on this case
  paralegalRate: 165,           // $/h blended
  reconstructionistCost: 12000, // typical accident-reconstruction expert per case
  twelvePrice: 2500,            // Twelve price per case
  get paralegalDollars() { return this.paralegalHours * this.paralegalRate; },      // 56,100
  get manualTotal() { return this.paralegalDollars + this.reconstructionistCost; }, // 68,100
  get netSaved() { return this.manualTotal - this.twelvePrice; },                   // 65,600
  get multiple() { return Math.round(this.manualTotal / this.twelvePrice); },       // ~27x
};

export const PLAN = {
  name: "Firm",
  seatsUsed: 4, seats: 8,
  casesUsed: 1, casesIncluded: 10,
  renews: "Aug 1, 2026",
  members: [
    { initials: "DH", name: "David Hale", role: "Partner", you: false },
    { initials: "HR", name: "Helena Rocha", role: "Partner · Admin", you: true },
    { initials: "MT", name: "Marcus Tran", role: "Associate", you: false },
    { initials: "SB", name: "Sofia Bello", role: "Paralegal", you: false },
  ],
};

export const USER = { initials: "HR", name: "Helena Rocha", email: "h.rocha@halerocha.com", firm: "Hale & Rocha LLP", role: "Partner · Admin" };
