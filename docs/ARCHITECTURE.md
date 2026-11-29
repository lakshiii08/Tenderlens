# TenderLens architecture

## System overview

```mermaid
flowchart LR
  User[Browser user] --> App[Next.js App Router UI]
  App --> Store{Persistence adapter}
  Store -->|Configured| Supa[(Supabase Auth, Postgres, private Storage)]
  Store -->|No Supabase config| IDB[(Browser IndexedDB)]
  App -->|PDF multipart| Extract[Node PDF extraction API]
  Extract --> Parse[pdf-parse: text and page references]
  App -->|Validated request| API[Authenticated Next.js APIs]
  API --> Gemini[Gemini API]
  API --> Engines[Eligibility, risk, proposal logic]
  API --> Reports[Hyper Elements report templates]
  Reports --> PDF[PDF bytes: preview and download]
  API --> Supa
```

## Frontend

`src/app/` defines the dashboard, analyzer, company profile, eligibility, risk, proposal, reports, settings, and auth routes. Shared shell and feature workspaces live in `src/components/`. Client components call typed API routes and storage adapters; server secrets and Gemini calls stay in server modules. `proxy.ts` refreshes Supabase auth cookies for protected navigation, while `/login`, `/register`, `/forgot-password`, and `/reset-password` remain outside the workspace shell.

## API and validation

`src/app/api/` contains PDF extraction, tender analysis, eligibility, risk, proposal, and report endpoints. The routes authenticate where persisted user data is accessed, validate request shapes, return structured error responses, and avoid exposing provider diagnostics. Gemini-backed records are validated before persistence. The PDF extraction API streams one multipart file with bounded file and request sizes before buffering it for parsing.

## PDF extraction pipeline

`src/app/api/analyze/route.ts` requires a PDF upload and enforces the size limit. `src/lib/pdf-extractor.ts` parses with `pdf-parse`, retaining per-page text and page numbers. The response distinguishes empty/scanned content from usable text. Image-only pages are flagged for OCR; there is no OCR engine in this release. When Supabase is configured, accepted PDFs are stored in private account-scoped buckets and the response carries the storage path.

## Gemini analysis pipeline

`src/lib/gemini.ts` accesses `GEMINI_API_KEY` on the server. Long text is split into overlapping chunks while carrying source page numbers. Prompt schemas request structured outputs; response JSON is parsed and checked with Zod and domain validators. Source citations are checked against extracted text, duplicate evidence is normalized, and missing details remain unknown or `[REQUIRES INPUT]`. Bounded retry/timeout behavior applies to model calls. Eligibility, risk, and proposal APIs layer task-specific checks on top of the shared Gemini functions. Proposal financial values remain user-entered and are calculated by deterministic integer-cent logic.

## Domain engines

- **Eligibility:** compares extracted requirements with company profile/evidence and records mandatory failures separately from suitability scoring. A score cannot erase a mandatory disqualification.
- **Risk:** groups findings across financial, legal, operational, technical, and compliance dimensions, retaining evidence, source references, severity, and mitigations.
- **Proposal:** generates editable technical draft content and stores financial line items separately. `src/lib/proposal-pricing.ts` (and the proposal pricing helpers) compute quantities, taxes, and totals without AI-set prices. Missing facts are marked for user input.

## Hyper Elements PDF rendering

Six templates in `src/lib/pdf/report-templates.tsx` construct Hyper Elements document trees for screening, eligibility, risk, technical bid, financial bid, and complete package reports. `src/app/api/reports/generate/route.tsx` validates request data, verifies the authenticated user's tender ownership when using Supabase, then calls `renderPdf` from `@hyper-elements/react/pdf`. The same resulting bytes power the embedded preview and download. Templates use documented document/page, typography, layout, table, header/footer, divider, and page-number components. They use self-hosted Noto Sans fonts. `scripts/pdf-report-scenarios.tsx` exercises all six report types and checks signatures, selectable text, source values, page furniture, and pricing.

## Supabase schema and access

The initial SQL migration is `supabase/migrations/202611280001_initial_schema.sql`. It creates account-owned company, tender/analysis, eligibility, risk, proposal/version, and generated-report records plus four private document buckets. RLS policies scope rows to `auth.uid()`, and child writes check parent ownership. Storage policies scope object paths to the authenticated user's ID. The app uses `@supabase/ssr` cookie-aware clients for server/browser auth and `@supabase/supabase-js` for browser data access; service-role credentials are not used. See `docs/supabase-schema.md` and `docs/supabase-setup.md` for exact setup.

When Supabase is unconfigured, existing storage adapters use IndexedDB in the current browser. This is a local fallback, not multi-user persistence or a cloud backup. Live two-account isolation must be tested against a configured Supabase project.

## Authentication, files, and authorization

Auth pages provide registration, login, password-reset request, reset, sign-out, and OAuth callback handling. API handlers check the Supabase user before account-scoped data access. RLS is the database boundary for direct client access; private bucket policies enforce account-prefixed object access. Signed file access checks ownership before generating URLs. The extraction route validates file size/type server-side. Browser uploads use publishable Supabase credentials only; the server secret `GEMINI_API_KEY` must not use a `NEXT_PUBLIC_` prefix.

## Data flow and persistence

The UI uses feature storage modules to read/write the current workspace's entities. With Supabase configured, they persist records and document paths through account-scoped queries; otherwise IndexedDB maintains local development data. Analysis responses carry source data into saved tender records. Eligibility/risk/proposal records refer to the selected tender and company. Report data is assembled from saved application records, validated by the report route, rendered to PDF, and stored in private storage when configured.

## Deployment boundary

Vercel runs the Next.js Node routes. The extraction endpoint accepts up to 19 MiB PDF files plus bounded multipart overhead, but Vercel's default request-body limit is 4.5 MB. Larger requests require explicit Vercel large request-body support and a compatible plan. Configure that platform feature before accepting larger uploads, or use a direct-to-private-storage upload flow. Gemini calls have bounded model timeouts and may need a plan with sufficient function duration. See the Vercel deployment notes in the README.
