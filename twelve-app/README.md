# Twelve — Case Intelligence (demo)

Front-end demo of Twelve, populated with the *Martinez v. Apex Freight Lines* golden case.
Next.js 14 (App Router) · TypeScript · Tailwind · Framer Motion · Lucide.

## Run locally
```bash
npm install
npm run dev       # http://localhost:3000
```

## Deploy (Vercel)
```bash
npm i -g vercel
vercel            # follow prompts — zero config
```
Or push to GitHub and "Import Project" on vercel.com.

## Structure
- `app/page.tsx` — shell: routing, keyboard nav, view transitions
- `components/` — Sidebar, Overview (funnel), Timeline (horizontal), Scene (SVG reconstruction),
  Findings (hypotheses / contradictions / missing / documents), SourceDrawer (scanned page + audit trail),
  Ingestion (animated processing), Overlays (reveal + 6-page report), CommandPalette (⌘K)
- `lib/facts.ts` — the source-linked fact set
- `lib/data.ts` — hypotheses, contradictions, missing items, documents, scene keyframes
- `lib/types.ts`, `lib/ui.ts` — types and shared helpers

## Notes
- Every fact carries document, Bates, page, confidence and an audit trail (extractor · source-verified).
- The scene is deterministic: positions from the CR-3 measurement table, speeds from the ECM record.
- This is the UI layer. The extraction pipeline (Phase B) fills the same data contract.

*Attorney work product styling is illustrative; not legal advice.*
