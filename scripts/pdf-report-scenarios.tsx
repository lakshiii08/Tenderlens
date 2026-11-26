import assert from "node:assert/strict";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { PDFParse } from "pdf-parse";
import { POST } from "@/app/api/reports/generate/route";
import { evaluateEligibility } from "@/lib/eligibility-engine";
import { buildRiskAnalysisResult } from "@/lib/risk-scoring";
import { appendProposalVersion, proposalSnapshot } from "@/lib/proposal-draft";
import { emptyCompanyProfile } from "@/types/company";
import type { TenderAnalysis, TenderEvidence } from "@/types/tender-analysis";
import type { ModelRiskFinding } from "@/types/risk-analysis";
import type { ProposalDraft } from "@/types/proposal";
import type { PdfReportRequest, PdfReportType } from "@/types/pdf-report";

const destination = path.resolve("tmp/pdfs/task7");
const screenshotDir = path.resolve("docs/screenshots/pdf-reports");
const now = new Date().toISOString();
const evidence = (value: string | null): TenderEvidence => ({ value, explanation: value ? "Copied from the extracted tender source." : "No value present in the fixture.", sourcePageNumbers: value ? [1] : [], supportingQuote: value, confidence: value ? "high" : "low" });
const fact = (value: string | null) => ({ ...evidence(value), conflictingFindings: [], requiresReview: false });
const set = (items: TenderEvidence[]) => ({ items, notSpecified: !items.length });

function makeAnalysis(longTender = true): TenderAnalysis {
  const g = { tenderTitle: fact("Municipal Water Automation Procurement"), tenderReferenceNumber: fact("MWA/2026/17"), issuingOrganization: fact("City Water Board"), department: fact("Infrastructure"), location: fact("Pune"), publicationDate: fact("25 November 2026"), submissionDeadline: fact("15 December 2026"), bidOpeningDate: fact(null), estimatedContractValue: fact("INR 50,000,000"), contractDuration: fact("24 months") };
  const turnover = evidence("Minimum annual turnover INR 50,000,000 for each of the previous three years.");
  const tech = Array.from({ length: longTender ? 36 : 2 }, (_, index) => evidence(`Technical deliverable ${index + 1}: design, deploy, test, document and maintain a secure water monitoring automation subsystem; demonstrate interoperability and provide complete handover documentation. Supporting details should be reviewed against the referenced tender section and relevant standards.`));
  return {
    generalInformation: g,
    financialRequirements: { emdAmount: fact("INR 1,500,000"), tenderProcessingFee: fact("INR 5,000"), minimumAnnualTurnover: { ...turnover, conflictingFindings: [], requiresReview: false }, netWorthRequirements: fact(null), performanceSecurity: fact("5% of contract value"), paymentConditions: set([evidence("Invoices payable within 60 days of acceptance.")]), penaltyAmounts: set([evidence("Liquidated damages capped at 10% of contract value.")]) },
    eligibilityRequirements: { companyRegistration: set([evidence("Valid company registration required.")]), minimumExperience: set([]), previousProjectRequirements: set([evidence("Three similar completed projects required.")]), requiredCertifications: set([evidence("ISO 9001:2015 required.")]), technicalQualifications: set([]), financialQualifications: set([turnover]), disqualificationConditions: set([]) },
    requiredDocuments: { registrationCertificates: set([evidence("Company registration certificate")]), gstCertificates: set([]), pan: set([]), auditedFinancialStatements: set([evidence("Audited statements for three financial years")]), workCompletionCertificates: set([evidence("Completion certificates for similar projects")]), experienceDocuments: set([]), technicalDocuments: set([evidence("Implementation methodology and project plan")]), otherMandatoryAttachments: set([]) },
    technicalSpecifications: { scopeOfWork: set([evidence("Design, supply, install, commission and support automation systems.")]), deliverables: set(tech), equipmentRequirements: set([]), technicalStandards: set([evidence("Applicable IEC standards")]), serviceRequirements: set([evidence("24 month maintenance support")]) },
    riskAnalysis: { strictDeadlines: set([evidence("Mobilization within 14 days after award.")]), financialRisks: set([evidence("High earnest money deposit of INR 1,500,000.")]), penaltyClauses: set([evidence("Liquidated damages capped at 10% of contract value.")]), terminationClauses: set([]), unfavorablePaymentTerms: set([]), unusualContractualObligations: set([]) },
  };
}

function makeCompany() {
  const company = emptyCompanyProfile();
  return { ...company, id: "pdf-fixture-company", basic: { ...company.basic, legalName: "TenderLens PDF Test Company", registrationNumber: "REG-TEST-001", companyType: "Private Limited", industry: "Water infrastructure" }, financial: { ...company.financial, turnover: [{ year: "FY 2023-24", amount: "60000000" }, { year: "FY 2024-25", amount: "61000000" }, { year: "FY 2025-26", amount: "59000000" }] }, experience: { ...company.experience, yearsOfOperation: "12", completedProjects: "4" }, certifications: { ...company.certifications, iso: "ISO 9001:2015" } };
}

function makeRisk(analysis: TenderAnalysis) {
  const scenarios: Array<[ModelRiskFinding["category"], string, ModelRiskFinding["severity"], string, string]> = [
    ["FINANCIAL", "High deposit exposure", "HIGH", "High earnest money deposit of INR 1,500,000.", "Confirm funds and deposit method with finance before bid approval."],
    ["LEGAL_CONTRACTUAL", "Liquidated damages exposure", "CRITICAL", "Liquidated damages capped at 10% of contract value.", "Review liability limits and escalation terms with legal counsel."],
    ["OPERATIONAL", "Short mobilization window", "HIGH", "Mobilization within 14 days after award.", "Validate staffing and mobilization capacity before committing."],
    ["TECHNICAL", "Standards compliance burden", "HIGH", "Applicable IEC standards", "Map every applicable standard to a tested deliverable."],
    ["COMPLIANCE", "Evidence completeness risk", "HIGH", "Three similar completed projects required.", "Validate project completion records and mandatory attachments."],
  ];
  const findings = scenarios.map(([category, title, severity, quote, recommendedMitigation]) => ({
    title, description: `${title} may create meaningful tender delivery or contractual exposure.`, category, severity, likelihood: "HIGH" as const,
    potentialBusinessImpact: "May delay delivery, consume working capital or create contract exposure.", recommendedMitigation,
    sourcePageNumber: 1, relevantClause: null, supportingQuotation: quote, confidence: "HIGH" as const, basis: "FACT" as const,
  }));
  return buildRiskAnalysisResult({ tenderId: "pdf-fixture-tender", analysis, model: "scenario-fixture", findings, totalPages: 280, analyzedPages: [1], analyzedChunks: 3 });
}

function makeProposal(companyId: string, analysis: TenderAnalysis, long = true, proposalType: "TECHNICAL" | "FINANCIAL" = "TECHNICAL"): ProposalDraft {
  const sections = long ? [
    { id: "intro", key: "technical.executive_summary", title: "Executive summary", blocks: [{ id: "summary", content: "This technical proposal describes a source-informed approach for the municipal water automation procurement. Confirm company-specific claims and complete each marked input before approval.", contentType: "SUGGESTED" as const, citations: [] }], lastGeneratedAt: now },
    { id: "method", key: "technical.methodology", title: "Implementation methodology", blocks: Array.from({ length: 32 }, (_, index) => ({ id: `method-${index}`, content: `Phase ${index + 1}: Plan, configure, test and document the assigned subsystem. [REQUIRES INPUT] Confirm the schedule and accountable resources against the approved project plan.`, contentType: "REQUIRES_INPUT" as const, citations: [] })), lastGeneratedAt: now },
  ] : [{ id: "commercial", key: "financial.assumptions", title: "Commercial assumptions", blocks: [{ id: "commercial-block", content: "Financial proposal prices below were manually entered for the scenario fixture.", contentType: "SUGGESTED" as const, citations: [] }], lastGeneratedAt: now }];
  const proposal = {
    id: `pdf-fixture-${proposalType.toLowerCase()}-proposal`, tenderId: "pdf-fixture-tender", tenderName: "Municipal Water Automation Procurement", tenderReference: "MWA/2026/17", companyId, companyName: "TenderLens PDF Test Company", proposalType, title: `${proposalType} proposal fixture`, status: "APPROVED" as const, qualificationWarning: false, sections, pricingItems: [
      { id: "line-a", description: "Monitoring station", quantity: 3, unit: "units", unitPrice: 10000.25, taxPercent: 18, sourcePageNumber: 12, sourceQuote: "Three monitoring stations." },
      { id: "line-b", description: "Installation services", quantity: 2, unit: "lots", unitPrice: 3500, taxPercent: 18, sourcePageNumber: null, sourceQuote: null },
    ], complianceMatrix: [], eligibilitySummary: null, riskSummary: null, createdAt: now, updatedAt: now, approvedAt: now, versions: [],
  } satisfies ProposalDraft;
  const draft = { ...proposal, versions: [{ version: 1, createdAt: now, note: "Fixture version", snapshot: proposalSnapshot(proposal) }] };
  return appendProposalVersion(draft, "Scenario fixture");
}

async function render(type: PdfReportType, base: Omit<PdfReportRequest, "type">, packageSections?: PdfReportRequest["packageSections"]) {
  const response = await POST(new Request("http://localhost/api/reports/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...base, type, ...(packageSections ? { packageSections } : {}) }) }));
  assert.equal(response.status, 200, `${type} generation failed: ${await response.clone().text()}`);
  assert.match(response.headers.get("content-type") ?? "", /application\/pdf/);
  assert.equal(response.headers.get("X-Hyper-Elements-Diagnostics"), "0", `${type} should render without Hyper Elements warnings`);
  const bytes = Buffer.from(await response.arrayBuffer());
  assert.ok(bytes.subarray(0, 5).toString() === "%PDF-", `${type} did not return a PDF`);
  const filename = `${type.toLowerCase()}.pdf`;
  await writeFile(path.join(destination, filename), bytes);
  const parser = new PDFParse({ data: bytes });
  const text = await parser.getText();
  assert.ok(text.total > 1, `${type} should span a cover and content page`);
  assert.equal(text.pages.length, text.total, `${type} page count metadata should match its rendered pages`);
  assert.ok(text.pages.every(page => page.text.includes("TENDERLENS") && page.text.includes("Page ") && page.text.length > 100), `${type} should have a branded header/footer and no empty pages`);
  assert.ok(text.text.length > 300, `${type} should contain selectable source text`);
  assert.ok(!/\b(undefined|null)\b/.test(text.text), `${type} contains unfilled runtime values`);
  if (type === "SCREENING") { assert.match(text.text, /15 December 2026/); if (base.tender.totalPages > 3) assert.match(text.text, /Technical deliverable 36/, "Long tender clauses must survive page splitting"); }
  if (type === "ELIGIBILITY") assert.match(text.text, /Suitability score/);
  if (type === "RISK") assert.match(text.text, /High deposit exposure/);
  if (type === "FINANCIAL_BID") {
    assert.match(text.text, /Grand total/);
    assert.match(text.text, /INR 10,000\.25/);
    assert.match(text.text, /INR 43,660\.89/);
  }
  if (type === "COMPLETE_BID_PACKAGE") assert.match(text.text, /Package contents/);
  const contentMatch = type === "SCREENING" ? /Technical deliverable 36/ : type === "FINANCIAL_BID" ? /Grand total/ : type === "COMPLETE_BID_PACKAGE" ? /High deposit exposure/ : /$^/;
  const contentPage = text.pages.find(result => contentMatch.test(result.text))?.num ?? Math.min(2, text.total);
  const screenshot = await parser.getScreenshot({ partial: [...new Set([1, contentPage])], desiredWidth: 1100, imageDataUrl: false });
  for (const renderedPage of screenshot.pages) {
    const suffix = renderedPage.pageNumber === 1 ? "cover" : "content";
    if (type === "SCREENING" || type === "FINANCIAL_BID" || type === "COMPLETE_BID_PACKAGE") await writeFile(path.join(screenshotDir, `${type.toLowerCase()}-${suffix}.png`), renderedPage.data);
  }
  await parser.destroy();
  console.log(`PASS ${type}: ${text.total} pages, ${text.text.length} selectable characters`);
}

async function main() {
  await mkdir(destination, { recursive: true }); await mkdir(screenshotDir, { recursive: true });
  const unsupported = await POST(new Request("http://localhost/api/reports/generate", { method: "POST", headers: { "content-type": "text/plain" }, body: "invalid" }));
  assert.equal(unsupported.status, 415, "The renderer API must reject unsupported content types");
  const analysis = makeAnalysis(); const company = makeCompany();
  const tender = { id: "pdf-fixture-tender", title: "Municipal Water Automation Procurement", reference: "MWA/2026/17", analyzedAt: now, totalPages: 280, analysis };
  const assessment = evaluateEligibility({ tenderId: tender.id, analysis, profile: company, pageReferences: [{ pageNumber: 1, reference: "Tender page 1" }] });
  const risk = makeRisk(analysis); const proposal = makeProposal(company.id, analysis);
  assert.ok(risk.scores.overall >= 70, "Risk report fixture should represent a high-risk tender");
  const base: Omit<PdfReportRequest, "type"> = { tenderId: tender.id, tender, company, eligibility: assessment, risk, proposal };
  const shortAnalysis = makeAnalysis(false);
  await render("SCREENING", { ...base, tender: { ...tender, totalPages: 3, analysis: shortAnalysis } });
  await render("SCREENING", base);
  await render("ELIGIBILITY", { ...base, proposal: null });
  await render("RISK", { ...base, proposal: null });
  await render("TECHNICAL_BID", base);
  const financialProposal = makeProposal(company.id, analysis, false, "FINANCIAL");
  await render("FINANCIAL_BID", { ...base, proposal: financialProposal });
  const packageSections = [
    { title: "Tender screening report", subtitle: "Scenario report", rows: [{ label: "Reference", value: tender.reference! }, { label: "Submission date", value: analysis.generalInformation.submissionDeadline.value! }] },
    { title: "Eligibility assessment", subtitle: assessment.overall, rows: assessment.findings.map(row => ({ label: `${row.status}: ${row.requirement}`, value: row.explanation })) },
    { title: "Risk intelligence report", subtitle: `Overall ${risk.scores.overall}/100`, rows: risk.findings.map(row => ({ label: row.title, value: row.recommendedMitigation })) },
    { title: "Approved technical proposal", subtitle: proposal.title, rows: proposal.sections.flatMap(section => section.blocks.map(block => ({ label: section.title, value: block.content }))) },
  ];
  await render("COMPLETE_BID_PACKAGE", { ...base, proposal: null }, packageSections);
  await rm(destination, { recursive: true, force: true });
}

void main().catch(error => { console.error(error); process.exitCode = 1; });
