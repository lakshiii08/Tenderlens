# TenderLens

**Tender intelligence for teams that need to decide whether—and how—to bid.** TenderLens turns tender PDFs into source-linked screening, eligibility and risk reviews, and editable proposal drafts.

## The problem and solution

Procurement teams spend time locating deadlines, qualification rules, financial conditions, and submission documents across long PDFs. TenderLens extracts searchable text with page references, asks Gemini for structured findings, compares those findings with a company profile, and keeps the resulting review and bid drafts together. AI outputs are review aids; they do not replace the tender or human verification.

## Features

- PDF upload, text extraction, page-by-page preview, and source references.
- Gemini-backed tender screening, eligibility assessment, risk analysis, and technical proposal drafting.
- Company profile and supporting-document tracking.
- Editable financial line items with deterministic tax and total calculations; AI does not set bid prices.
- Supabase Auth, per-account persistence, RLS-protected records, and private document buckets when configured. Without Supabase configuration, the app uses browser-local IndexedDB.
- Six generated report types, including a complete bid package, rendered as PDFs by Hyper Elements.

## Product tour

The workspace follows a tender from document intake through review and bid preparation:

1. **Analyze a tender:** upload a PDF, inspect extracted text and page references, then generate a source-linked screening.
2. **Check fit and risk:** add company qualifications and supporting documents, then compare the saved tender with the company profile and review its risks.
3. **Prepare a bid:** create and edit a technical proposal, enter financial line items, and review the calculated totals.
4. **Export reports:** preview or download generated PDF reports for screening, eligibility, risk, technical and financial bids, or the complete bid package.

The app screenshots below show the actual local interface and its setup/empty states. They do not depict generated analysis results. The PDF examples use synthetic records rendered by the report endpoint's scenario suite. Live AI and Supabase workflows are not shown because this checkout has no project credentials configured.

| Dashboard | Tender analyzer |
| --- | --- |
| ![TenderLens dashboard](docs/screenshots/application/dashboard.png) | ![Tender analyzer](docs/screenshots/application/analyzer.png) |

| Tender upload | Company profile |
| --- | --- |
| ![Tender upload screen](docs/screenshots/application/tender-upload.png) | ![Company profile](docs/screenshots/application/company.png) |

| Eligibility | Risk analysis |
| --- | --- |
| ![Eligibility screen](docs/screenshots/application/eligibility.png) | ![Risk analysis screen](docs/screenshots/application/risk.png) |

| Proposal workspace | Proposal editor |
| --- | --- |
| ![Proposal workspace](docs/screenshots/application/proposals.png) | ![Proposal editor](docs/screenshots/application/proposal-editor.png) |

| Reports | Settings |
| --- | --- |
| ![Reports screen](docs/screenshots/application/reports.png) | ![Settings screen](docs/screenshots/application/settings.png) |

Responsive examples: [dashboard on tablet](docs/screenshots/application/dashboard-tablet.png), [dashboard on mobile](docs/screenshots/application/dashboard-mobile.png), [tender upload on tablet](docs/screenshots/application/tender-upload-tablet.png), [tender upload on mobile](docs/screenshots/application/tender-upload-mobile.png), and [analyzer on mobile](docs/screenshots/application/analyzer-mobile.png).

### Generated PDF examples

![Tender screening report](docs/screenshots/pdf-reports/screening-cover.png)

![Financial bid report](docs/screenshots/pdf-reports/financial_bid-content.png)

![Complete bid package](docs/screenshots/pdf-reports/complete_bid_package-content.png)

## Stack and architecture

Next.js App Router, React, TypeScript, Tailwind CSS, Gemini via `@google/genai`, Supabase Auth/Database/Storage, `pdf-parse`, and `@hyper-elements/react`. See [Architecture](docs/ARCHITECTURE.md), [Supabase setup](docs/supabase-setup.md), and [database schema](docs/supabase-schema.md).

### Tender workflow

1. Upload one PDF. The server validates the multipart request, PDF signature, and size before extracting text and page references.
2. The app previews extracted pages. Image-only/scanned PDFs are identified as requiring OCR; this release does not perform OCR.
3. Authenticated API routes call Gemini using server-only credentials. Responses are schema-validated, source references checked, and missing facts left unknown.
4. Tender, company, assessment, risk, proposal, and report records persist through the configured Supabase adapter, or in browser-local IndexedDB when Supabase is absent.
5. Users review and edit results. Reports are rendered on the server by Hyper Elements and can be previewed or downloaded as PDFs.

### Gemini

The Gemini key is read only on the server. Long documents are divided into overlapping, page-aware chunks; response schemas are validated before application use. Transient rate-limit/server errors receive bounded retries. Prices are entered by the user and calculated locally. See `src/lib/gemini.ts` and the API routes for implementation details.

### Hyper Elements PDF rendering

Hyper Elements renders the reports users preview and download; it is part of the actual report path. The six typed templates in `src/lib/pdf/report-templates.tsx` build screening, eligibility, risk, technical bid, financial bid, and complete bid package documents from `@hyper-elements/react` components. The API route at `src/app/api/reports/generate/route.tsx` validates report data, calls `renderPdf` from `@hyper-elements/react/pdf`, and returns PDF bytes. The report editor preview and downloaded file use those same bytes.

To reproduce the rendered reports locally, install dependencies and run the PDF scenario suite:

```bash
npm install
npm run test:pdf-reports
```

The suite sends synthetic report fixtures through the report API route and renders all six report types. It checks that each response is a valid, selectable-text PDF with expected source content, page headers/footers, and pricing. It saves generated PDFs under `tmp/pdfs/task7/` and refreshes representative rendered-page PNG captures under `docs/screenshots/pdf-reports/`. The three PDF examples above are those rendered captures: screening cover, financial bid content page, and complete bid package content page. The scenario implementation is in `scripts/pdf-report-scenarios.tsx`.

### Supabase

Apply the reviewed SQL migration in `supabase/migrations/` to a new or existing Supabase project, configure Auth redirect URLs, and create the documented private buckets. Row-level security protects user-owned tables and storage objects. Follow [Supabase setup](docs/supabase-setup.md); do not use a service-role key in the browser.

## Local development

Requirements: Node.js 20.9 or newer and npm.

```bash
npm install
Copy-Item .env.example .env.local
npm run dev
```

Set real values in `.env.local` for Gemini and Supabase features. Placeholder values do not connect to a service. Without Supabase, browser-local storage mode is available. Without a Gemini key, AI routes return an error rather than a completed analysis.

| Variable | Required for | Exposure |
| --- | --- | --- |
| `GEMINI_API_KEY` | AI screening, eligibility, risk, and drafting | Server only; secret |
| `GEMINI_MODEL` | Gemini model selection; defaults to `gemini-3.8-flash` | Server only |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Auth, persistence, and private storage | Public project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase browser/server session clients | Publishable key; RLS is still required |

Never put secrets in `NEXT_PUBLIC_*` variables. `.env.local` is ignored by Git; `.env.example` contains placeholders only.

## Database and auth setup

1. Create a Supabase project and set the two `NEXT_PUBLIC_SUPABASE_*` values.
2. Apply `supabase/migrations/202611280001_initial_schema.sql` using the Supabase SQL editor or your migration workflow. The migration creates the app schema, RLS policies, ownership checks, and private buckets; review its effects before applying to a database with existing data.
3. Configure email confirmation, password reset, production Site URL, and allowed callback URLs as described in `docs/supabase-setup.md`. Configure SMTP for production email delivery.
4. Set `GEMINI_API_KEY` and a supported `GEMINI_MODEL` on the server to enable analysis.

No live Supabase project is configured in this checkout, so multi-account isolation and live auth/storage behavior still need verification after setup.

## Commands

```bash
npm run dev
npm run lint
npx tsc --noEmit
npm test
npm run build
```

The test command runs eligibility, risk, proposal, and PDF report scenario suites. `npm run test:pdf-reports` also renders test PDFs and updates QA captures under `docs/screenshots/pdf-reports/`.

## Vercel deployment

Import the repository into Vercel, choose the Next.js preset, and set the environment variables above in the relevant environments. Apply the Supabase migration and configure Supabase Auth's production redirect URLs before enabling sign-in. Use a supported Node.js runtime and verify each live integration after deployment.

The upload API currently accepts PDFs up to **19 MiB**, with bounded multipart overhead. Vercel Functions have a 4.5 MB request-body limit by default. Larger uploads require Vercel's large request-body support, which is currently documented as a public beta and has plan/runtime requirements; configure and verify that feature in the Vercel project before relying on uploads above the default limit. If that feature is unavailable, keep uploads below Vercel's default request limit or use a direct-to-private-Supabase upload flow. See Vercel's [request payload limit](https://vercel.com/docs/errors/function_payload_too_large) and [large request body announcement](https://vercel.com/changelog/vercel-functions-now-support-request-bodies-up-to-20mib). Gemini requests can take several minutes; validate the selected Vercel plan's function duration against the bounded API timeout before production use.

No Vercel CLI or production credentials are configured in this workspace, so no deployment URL is claimed.

## Known limitations and next improvements

- OCR for scanned/image-only PDFs is not implemented.
- Supabase, Gemini, email delivery, cross-account RLS, and deployed behavior need live credentialed verification.
- The fallback IndexedDB data stays in the current browser and is not a cloud backup.
- One company profile per account is supported; multi-company workspaces are not.
- Vercel's default function request size is smaller than the app's maximum upload, so large-upload deployment needs explicit platform support or a direct storage upload path.
- Proposal approval is represented in the data flow; a multi-person approval workflow and notifications are not available.
- Useful next work includes OCR, direct-to-storage uploads, stronger collaborative review, and automated browser end-to-end tests against a dedicated Supabase test project.

## Hyper Elements challenge checklist

The [official challenge announcement](https://github.com/hyper-elements/hyper-elements/discussions/209) describes a public GitHub repository, a README with project explanation, Hyper Elements usage, reproduction instructions and a screenshot/GIF/video, plus submission through the official form. It does not require a live deployment. This repository is connected to `https://github.com/lakshiii08/Tenderlens.git`, but GitHub CLI is not authenticated here, so visibility, latest remote state, starring, and submission have not been verified or performed. The project has not been submitted.
