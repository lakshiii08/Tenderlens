# TenderLens

TenderLens screens tender PDFs, compares requirements against company evidence, analyzes procurement risks, and helps prepare bid proposal drafts.

## Hyper Elements PDF engine

TenderLens uses the installed `@hyper-elements/react` document primitives because one typed component tree provides consistent, reusable layouts for print documents and PDF output. The PDF route uses the documented `Document`, `Document.Page`, `PageHeader`, `PageFooter`, `PageNumber`, `Table`, `TableRow`, `TableCell`, `Heading`, `Text`, `Column`, `Row`, and `Divider` components. The server calls `renderPdf` from `@hyper-elements/react/pdf`; it does not substitute a browser print flow or another renderer. Self-hosted Noto Sans WOFF fonts are included under `public/fonts/` and passed through the documented `renderPdf({ fonts })` option.

The reusable templates in `src/lib/pdf/report-templates.tsx` render six types from validated application records: tender screening, eligibility assessment, risk intelligence, technical bid proposal, financial bid proposal, and a complete bid package. `src/app/api/reports/generate/route.tsx` validates the request, renders the Hyper Elements tree, and returns PDF bytes. The reports workspace loads the current tender, company profile, eligibility/risk results, and saved proposals from browser storage. It uses the returned PDF bytes for both its embedded preview and download. The embedded browser PDF viewer supplies page navigation; the workspace exposes zoom controls.

Financial totals use the same integer-cent calculations as the proposal editor. Prices are user-entered, never supplied by the AI service; blank lines remain visibly unpriced and are excluded from totals. Missing facts are shown as `Not provided` or `[REQUIRES INPUT]`. Proposal records must be marked approved to be selected as proposal documents in a complete package. All outputs state that human review is required.

### Reproduce PDF rendering tests

Run `npm run test:pdf-reports`. This calls the report route with test fixtures for all six templates, verifies PDF signatures and selectable text, checks page headers/footers and source values, and checks financial totals. It removes transient PDFs after verification and writes actual rendered QA captures from representative screening, financial, and complete package PDFs to `docs/screenshots/pdf-reports/`.

The screenshots below are raster captures made from PDFs returned by the Hyper Elements report route during the test run.

#### Tender screening report

![TenderLens generated screening report cover](docs/screenshots/pdf-reports/screening-cover.png)

#### Financial bid proposal

![TenderLens generated financial bid content page](docs/screenshots/pdf-reports/financial_bid-content.png)

#### Complete bid package

![TenderLens generated bid package content page](docs/screenshots/pdf-reports/complete_bid_package-content.png)

The report API accepts JSON application data up to 15 MB. Company and tender records remain browser-local in this project, with one current company profile. There is no company-logo field in the profile schema, so reports use the TenderLens text wordmark and do not invent or embed a logo; the documented Hyper Elements `Image` element and `renderPdf({ images })` option can support a supplied image later. The installed guide documents A4/A3/A5/Letter/Legal/Tabloid, portrait/landscape, explicit `Document.Page` pagination, tables and page numbering; it does not expose a table-specific repeat-header or keep-with-next control. These templates split long source tables into explicit pages and repeat table headings. Check all generated source data and any Hyper Elements diagnostics before using a report.
