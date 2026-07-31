"use client";
import { X } from "lucide-react";

// Data-protection & legal page (R). Written for the partner who will look for it:
// work-product positioning, encryption, deletion rights, sub-processors.
export function Security({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[70] bg-ink/55 backdrop-blur-sm flex flex-col" onClick={onClose}>
      <div className="max-w-[760px] w-[94%] mx-auto my-8 bg-paper rounded-[18px] shadow-s3 overflow-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-8 pt-7 pb-4 border-b border-line-2 sticky top-0 bg-paper">
          <div>
            <div className="font-mono text-[10px] tracking-[.12em] uppercase text-ink-3">Twelve</div>
            <h1 className="text-[22px] font-semibold tracking-tightish">Security &amp; data protection</h1>
          </div>
          <button onClick={onClose} className="text-ink-4 hover:text-ink"><X size={18} /></button>
        </div>

        <div className="px-8 py-6 space-y-6">
          <Banner>Everything Twelve produces is <b>attorney work product</b>, prepared at the direction of counsel and held in confidence. Twelve is a litigation-support tool; it does not provide legal advice.</Banner>

          <Section title="Where your documents live">
            Uploaded documents are stored encrypted at rest (AES-256 via Cloudflare R2) and transmitted over TLS. Each firm's data is isolated by a firm identifier enforced on every request — one firm can never read another firm's cases.
          </Section>

          <Section title="How the AI is used">
            Extraction runs against the Anthropic API under a zero-retention configuration: prompts and documents are not retained by the model provider to train models. Every extracted fact is linked to a verbatim source excerpt on a specific page; the tool does not generate unsourced claims.
          </Section>

          <Section title="Your control over the data">
            <ul className="list-disc pl-5 space-y-1.5">
              <li>Delete any case at any time — its documents and stored files are permanently removed.</li>
              <li>An access log records who viewed, downloaded, or deleted each case, and when.</li>
              <li>Export your work product as a self-contained PDF you own.</li>
            </ul>
          </Section>

          <Section title="Sub-processors">
            <ul className="list-disc pl-5 space-y-1.5">
              <li><b>Anthropic</b> — AI extraction (zero-retention).</li>
              <li><b>Cloudflare R2</b> — encrypted document storage.</li>
              <li><b>Stripe</b> — payment processing (no card data touches our servers).</li>
              <li><b>Railway / Vercel</b> — application hosting.</li>
            </ul>
          </Section>

          <Section title="Compliance roadmap">
            A Data Processing Agreement (DPA) is available on request. SOC 2 Type I is in progress, Type II to follow. Encrypted backups and formal incident response are maintained.
          </Section>

          <Section title="Terms, in brief">
            Twelve is provided as a professional tool for licensed legal teams. Output must be reviewed by a qualified attorney before use; the attorney validates, the tool assists. Twelve makes no warranty as to case outcomes and is not a substitute for professional judgment.
          </Section>

          <div className="font-mono text-[10px] text-ink-4 pt-2 border-t border-line-2">
            Questions from your security team? This page is the starting point — a full DPA and security questionnaire response are available on request.
          </div>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h2 className="text-[13px] font-semibold tracking-tightish mb-1.5">{title}</h2>
      <div className="text-[12.5px] leading-[1.7] text-ink-2">{children}</div>
    </div>
  );
}
function Banner({ children }: { children: React.ReactNode }) {
  return <div className="text-[12.5px] leading-[1.7] text-ink-2 bg-sig-bg border border-sig/20 rounded-xl p-4">{children}</div>;
}
