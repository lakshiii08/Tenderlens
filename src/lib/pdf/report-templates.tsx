import { Column, Divider, Document, Heading, PageFooter, PageHeader, PageNumber, Row, Table, TableCell, TableRow, Text } from "@hyper-elements/react";
import { isValidElement } from "react";
import type { CompanyProfile } from "@/types/company";
import type { TenderAnalysis, TenderEvidence } from "@/types/tender-analysis";
import type { EligibilityResult } from "@/types/eligibility";
import type { RiskAnalysisResult } from "@/types/risk-analysis";
import type { ProposalBlock, ProposalDraft } from "@/types/proposal";
import type { PdfReportRequest } from "@/types/pdf-report";
import { calculateProposalPricing, lineSubtotalCents } from "@/lib/proposal-pricing";
import { RISK_CATEGORY_WEIGHTS } from "@/lib/risk-scoring";

const C = { ink: "#111111", body: "#3f3f3f", muted: "#737373", line: "#d4d4d4", pale: "#f5f5f5", primary: "#202020", warning: "#765800", white: "#ffffff" };
const money = (rupees: number | null) => rupees === null ? "[REQUIRES INPUT]" : `INR ${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 2 }).format(rupees)}`;
const val = (value: string | null | undefined) => value?.trim() || "Not provided";
const evidenceText = (items: TenderEvidence[]) => items.length ? items.map(item => `${val(item.value)}${item.sourcePageNumbers.length ? ` (page ${item.sourcePageNumbers.join(", ")})` : ""}`).join("; ") : "Not provided";
const label = (key: string) => key.replace(/([A-Z])/g, " $1").replace(/^./, char => char.toUpperCase());
type RowData = { label: string; value: string };
type Header = { label: string; width?: number };

function splitLongRows(rows: RowData[], maxLength = 300): RowData[] {
  return rows.flatMap(row => {
    if (row.value.length <= maxLength) return [row];
    const values: RowData[] = [];
    for (let cursor = 0; cursor < row.value.length; cursor += maxLength) values.push({ label: cursor ? `${row.label} (continued)` : row.label, value: row.value.slice(cursor, cursor + maxLength) });
    return values;
  });
}
function rowPages(rows: RowData[], size = 4): RowData[][] {
  const split = splitLongRows(rows);
  return Array.from({ length: Math.max(1, Math.ceil(split.length / size)) }, (_, index) => split.slice(index * size, index * size + size));
}
function TableBlock({ headers, rows }: { headers: Header[]; rows: string[][] }) {
  return <Table style={{ fontSize: 8, cellPadding: [6, 6], rowBorder: { width: 1, style: "solid", color: C.line } }}>
    <TableRow header style={{ backgroundColor: C.pale }}>{headers.map(header => <TableCell key={header.label} style={{ width: header.width, color: C.ink, fontWeight: 700 }}>{header.label}</TableCell>)}</TableRow>
    {rows.map((row, index) => <TableRow key={`${index}-${row[0]}`}>{row.map((value, cell) => <TableCell key={`${index}-${cell}`} style={{ color: cell ? C.body : C.ink, fontWeight: cell ? 400 : 700 }}>{value}</TableCell>)}</TableRow>)}
  </Table>;
}
function PageSection({ title, children }: { title: string; children: React.ReactNode }) {
  return <Column style={{ gap: 8 }}><Heading level={2} style={{ color: C.primary, fontSize: 14 }}>{title}</Heading><Divider style={{ borderTop: { width: 1, style: "solid", color: C.line } }} />{children}</Column>;
}
function TablePages({ title, rows, headers = [{ label: "Requirement", width: 155 }, { label: "Application data and source" }] }: { title: string; rows: RowData[]; headers?: Header[] }) {
  return rowPages(rows).map((pageRows, pageIndex) => <PageSection key={`${title}-${pageIndex}`} title={pageIndex ? `${title} (continued)` : title}>
    <TableBlock headers={headers} rows={pageRows.map(row => [row.label, row.value])} />
  </PageSection>);
}
function BulletPages({ title, items }: { title: string; items: string[] }) {
  const splitItems = items.flatMap(item => { const result: string[] = []; for (let index = 0; index < item.length; index += 350) result.push(item.slice(index, index + 350)); return result; });
  const pages = Array.from({ length: Math.max(1, Math.ceil(splitItems.length / 3)) }, (_, index) => splitItems.slice(index * 3, index * 3 + 3));
  return pages.map((pageItems, pageIndex) => <PageSection key={`${title}-${pageIndex}`} title={pageIndex ? `${title} (continued)` : title}>
    {pageItems.length ? <Column style={{ gap: 7 }}>{pageItems.map((item, index) => <Text key={`${index}-${item.slice(0, 24)}`} style={{ color: C.body }}>- {item}</Text>)}</Column> : <Text style={{ color: C.muted }}>Not provided</Text>}
  </PageSection>);
}
function BrandDocument({ title, kind, tender, bodyPages }: { title: string; kind: string; tender: PdfReportRequest["tender"]; bodyPages: React.ReactNode[] }) {
  const docNumber = `${kind.slice(0, 3).toUpperCase()}-${tender.id.slice(0, 8).toUpperCase()}`;
  const pageGroups: React.ReactNode[][] = [];
  let currentPage: React.ReactNode[] = [];
  let currentWeight = 0;
  for (const node of bodyPages) {
    const weight = contentWeight(node);
    if (currentPage.length && currentWeight + weight > 1300) { pageGroups.push(currentPage); currentPage = []; currentWeight = 0; }
    currentPage.push(node); currentWeight += weight;
  }
  if (currentPage.length) pageGroups.push(currentPage);
  return <Document size="A4" margin={{ top: 52, right: 48, bottom: 48, left: 48 }} title={title} lang="en" fonts={[{ family: "TenderLens Noto Sans", src: "tenderlens-noto-regular.woff", format: "woff", weight: 400 }, { family: "TenderLens Noto Sans", src: "tenderlens-noto-bold.woff", format: "woff", weight: 700 }]} style={{ color: C.ink, backgroundColor: C.white, fontFamily: "TenderLens Noto Sans, Arial, sans-serif", fontSize: 9, lineHeight: 1.45, gap: 14 }}>
    <PageHeader style={{ padding: [0, 0, 8, 0], border: { bottom: { width: 1, style: "solid", color: C.line } } }}><Row style={{ justifyContent: "space-between", alignItems: "center" }}><Text style={{ color: C.primary, fontSize: 10, fontWeight: 700, letterSpacing: 1 }}>TENDERLENS  /  PROCUREMENT INTELLIGENCE</Text><Text style={{ color: C.muted, fontSize: 7 }}>{docNumber}</Text></Row></PageHeader>
    <Document.Page>
      <Column style={{ gap: 12 }}>
        <Column style={{ gap: 10, justifyContent: "center", padding: 30, backgroundColor: C.pale, border: { left: { width: 4, style: "solid", color: C.primary } } }}>
          <Text style={{ color: C.primary, fontSize: 8, fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase" }}>{kind}  /  CONFIDENTIAL</Text>
          <Heading level={1} style={{ color: C.ink, fontSize: 25, lineHeight: 1.16 }}>{title}</Heading>
          <Text style={{ color: C.body, fontSize: 12, fontWeight: 700 }}>{tender.title}</Text>
          <Text style={{ color: C.muted, fontSize: 9 }}>Reference: {val(tender.reference)}  |  Document: {docNumber}</Text>
          <Text style={{ color: C.muted, fontSize: 8 }}>Generated {new Date().toLocaleDateString("en-IN", { dateStyle: "long" })}  |  Source pages: {tender.totalPages}</Text>
        </Column>
        <Text style={{ color: C.muted, fontSize: 8 }}>Internal working document. Verify all source material and complete human review before external submission or reliance. This report does not certify eligibility, evidence authenticity, or bid readiness.</Text>
      </Column>
    </Document.Page>
    {pageGroups.map((group, index) => <Document.Page key={`body-${index}`} style={{ gap: 12 }}><Column style={{ gap: 12 }}>{group}</Column></Document.Page>)}
    <PageFooter style={{ padding: [7, 0, 0, 0], border: { top: { width: 1, style: "solid", color: C.line } } }}><Row style={{ justifyContent: "space-between" }}><Text style={{ color: C.muted, fontSize: 7 }}>TenderLens  |  Confidential procurement working paper</Text><Text style={{ color: C.muted, fontSize: 7 }}>{docNumber}  |  Page <PageNumber /> of <PageNumber total /></Text></Row></PageFooter>
  </Document>;
}

function contentWeight(value: unknown): number {
  if (typeof value === "string") return value.length;
  if (typeof value === "number" || typeof value === "boolean" || value == null) return 0;
  if (Array.isArray(value)) return value.reduce((sum, item) => sum + contentWeight(item), 0);
  if (isValidElement(value)) {
    const props = value.props as Record<string, unknown>;
    return Object.entries(props).reduce((sum, [key, item]) => sum + (["key", "ref", "style", "children"].includes(key) ? 0 : contentWeight(item)), 0) + contentWeight(props.children);
  }
  if (typeof value === "object") return Object.entries(value as Record<string, unknown>).reduce((sum, [key, item]) => sum + (key === "style" ? 0 : contentWeight(item)), 0);
  return 0;
}

function analysisRows(analysis: TenderAnalysis) {
  return [
    ...Object.entries(analysis.generalInformation).map(([key, item]) => ({ label: label(key), value: `${val(item.value)}${item.conflictingFindings.length ? ` | Conflicts: ${item.conflictingFindings.map(conflict => val(conflict.value)).join("; ")}` : ""}${item.sourcePageNumbers.length ? ` | Page ${item.sourcePageNumbers.join(", ")}` : ""}` })),
    ...Object.entries(analysis.financialRequirements).map(([key, item]) => ({ label: label(key), value: "items" in item ? evidenceText(item.items) : `${val(item.value)}${item.sourcePageNumbers.length ? ` | Page ${item.sourcePageNumbers.join(", ")}` : ""}` })),
  ];
}
function companyRows(company: CompanyProfile): RowData[] {
  return [
    { label: "Legal name", value: val(company.basic.legalName) }, { label: "Registration", value: val(company.basic.registrationNumber) }, { label: "Company type", value: val(company.basic.companyType) },
    { label: "GSTIN / PAN", value: `${val(company.basic.gstin)} / ${val(company.basic.pan)}` }, { label: "Registered address", value: val(company.basic.registeredAddress) }, { label: "Industry", value: val(company.basic.industry) },
  ];
}
function tenderRequirementGroups(analysis: TenderAnalysis) {
  const groups: Array<[string, Record<string, { items: TenderEvidence[] }>]> = [["Eligibility conditions", analysis.eligibilityRequirements], ["Required documents", analysis.requiredDocuments], ["Technical specifications", analysis.technicalSpecifications]];
  return groups.map(([title, values]) => ({ title, items: Object.entries(values).flatMap(([key, set]) => set.items.map(item => `${label(key)}: ${val(item.value)}${item.sourcePageNumbers.length ? ` (page ${item.sourcePageNumbers.join(", ")})` : ""}`)) }));
}
function qualificationPages(result: EligibilityResult): React.ReactNode[] {
  const summary: RowData[] = [
    { label: "Mandatory qualification", value: result.overall.replaceAll("_", " ") },
    { label: "Mandatory conditions", value: `${result.mandatory.verified} verified, ${result.mandatory.failed} failed, ${result.mandatory.missing} missing, ${result.mandatory.needsReview} needs review of ${result.mandatory.total}` },
    { label: "Suitability score", value: result.suitability.assessedRequirements ? `${result.suitability.score}/100 (${result.suitability.assessedRequirements} non-mandatory requirements)` : "Not scored" },
  ];
  const findings = result.findings.map(item => ({ label: `${item.status} | ${item.requirement}${item.threshold ? ` | Threshold: ${item.threshold}` : ""}${item.mandatory ? " | Mandatory" : ""}`, value: `${val(item.companyInformation)} | ${item.explanation} | Company evidence: ${item.companyEvidence.map(source => `${source.documentName}, ${source.pageReference}: ${source.quote}`).join("; ") || "Not provided"} | Tender pages: ${item.tenderSource.pageNumbers.join(", ") || "Not provided"}${item.tenderSource.clause ? ` | Clause: ${item.tenderSource.clause}` : ""}${item.tenderSource.pages.length ? ` | Source text: ${item.tenderSource.pages.join("; ")}` : ""}` }));
  return [...TablePages({ title: "Assessment summary", rows: summary }), ...rowPages(findings, 5).map((rows, index) => <PageSection key={`findings-${index}`} title={index ? "Requirement comparison (continued)" : "Requirement comparison"}><TableBlock headers={[{ label: "Requirement / threshold", width: 170 }, { label: "Company evidence and status" }]} rows={rows.map(row => [row.label, row.value])} /></PageSection>), ...BulletPages({ title: "Failed mandatory requirements", items: result.failedMandatoryRequirements }), ...BulletPages({ title: "Missing information and documents", items: [...result.missingDocuments, ...result.recommendations] })];
}
function riskPages(report: RiskAnalysisResult): React.ReactNode[] {
  const scoreRows: RowData[] = [
    { label: "Overall risk score", value: `${report.scores.overall}/100` },
    { label: `Financial (${RISK_CATEGORY_WEIGHTS.FINANCIAL * 100}%)`, value: `${report.scores.financial}/100` }, { label: `Legal / contractual (${RISK_CATEGORY_WEIGHTS.LEGAL_CONTRACTUAL * 100}%)`, value: `${report.scores.legal}/100` },
    { label: `Operational (${RISK_CATEGORY_WEIGHTS.OPERATIONAL * 100}%)`, value: `${report.scores.operational}/100` }, { label: `Technical (${RISK_CATEGORY_WEIGHTS.TECHNICAL * 100}%)`, value: `${report.scores.technical}/100` }, { label: `Compliance (${RISK_CATEGORY_WEIGHTS.COMPLIANCE * 100}%)`, value: `${report.scores.compliance}/100` },
    { label: "Severity distribution", value: `${report.severityDistribution.critical} critical | ${report.severityDistribution.high} high | ${report.severityDistribution.medium} medium | ${report.severityDistribution.low} low` }, { label: "Summary", value: report.summary },
  ];
  const findings: RowData[] = report.findings.map(item => ({ label: `${item.riskId} | ${item.severity} | ${item.title}`, value: `${item.description} | Source: ${item.sourceReferences.map(source => `Page ${source.pageNumber}${source.relevantClause ? `, ${source.relevantClause}` : ""}: ${source.supportingQuotation}`).join("; ")} | Mitigation: ${item.recommendedMitigation}` }));
  return [...TablePages({ title: "Overall risk and category breakdown", rows: scoreRows }), ...report.findings.filter(item => ["CRITICAL", "HIGH"].includes(item.severity)).map(item => <PageSection key={item.riskId} title={`${item.riskId} | ${item.severity} ${item.category.replaceAll("_", " ")} | ${item.title}`}><Text style={{ color: C.body }}>{item.description}</Text><Text style={{ color: C.muted, fontSize: 8 }}>Source: {item.sourceReferences.map(source => `Page ${source.pageNumber}${source.relevantClause ? `, ${source.relevantClause}` : ""}: ${source.supportingQuotation}`).join("; ")}</Text><Text style={{ color: C.primary }}>Mitigation: {item.recommendedMitigation}</Text></PageSection>), ...rowPages(findings, 5).map((rows, index) => <PageSection key={`all-risks-${index}`} title={index ? "All findings (continued)" : "All risk findings"}><TableBlock headers={[{ label: "Risk finding", width: 165 }, { label: "Description, source, and mitigation" }]} rows={rows.map(row => [row.label, row.value])} /></PageSection>), <PageSection key="risk-method" title="Assessment methodology"><Text style={{ color: C.body }}>Each finding receives a severity value from 1–4 and a likelihood value from 1–3; their product is normalized against 12. Category scores average normalized finding scores, and the overall score combines categories with the displayed weights. Category weights: Financial {RISK_CATEGORY_WEIGHTS.FINANCIAL * 100}%, Legal/contractual {RISK_CATEGORY_WEIGHTS.LEGAL_CONTRACTUAL * 100}%, Operational {RISK_CATEGORY_WEIGHTS.OPERATIONAL * 100}%, Technical {RISK_CATEGORY_WEIGHTS.TECHNICAL * 100}%, and Compliance {RISK_CATEGORY_WEIGHTS.COMPLIANCE * 100}%. Source coverage: {report.coverage.analyzedPages} of {report.coverage.totalPages} pages across {report.coverage.analyzedChunks} chunks. {report.coverage.warning ?? ""}</Text></PageSection>];
}
function splitBlock(block: ProposalBlock, maxLength = 650) {
  const pieces: string[] = [];
  for (let cursor = 0; cursor < block.content.length; cursor += maxLength) pieces.push(block.content.slice(cursor, cursor + maxLength));
  return pieces.length ? pieces : [""];
}
function proposalPages(proposal: ProposalDraft, financial: boolean): React.ReactNode[] {
  const facts = proposal.sections.flatMap(section => section.blocks.map((block, index) => ({ title: `${section.title}${index ? " (continued)" : ""}`, block })));
  const pages: React.ReactNode[] = [
    ...TablePages({ title: "Proposal status and company", rows: [{ label: "Company", value: proposal.companyName }, { label: "Proposal status", value: proposal.status }, { label: "Eligibility warning", value: proposal.qualificationWarning ? "Review qualification gaps before use" : "No recorded qualification warning" }] }),
  ];
  const pieces = facts.flatMap(({ title, block }) => splitBlock(block).map((content, index) => ({ id: `${block.id}-${index}`, title: index ? `${title} (continued)` : title, block, content, index })));
  const contentPages = Array.from({ length: Math.ceil(pieces.length / 2) }, (_, pageIndex) => {
    const pagePieces = pieces.slice(pageIndex * 2, pageIndex * 2 + 2);
    return <PageSection key={`proposal-page-${pageIndex}`} title={pageIndex ? `${pagePieces[0]?.title} / continued` : pagePieces[0]?.title ?? "Proposal content"}><Column style={{ gap: 9 }}>{pagePieces.map(piece => <Column key={piece.id} style={{ gap: 3 }}><Text style={{ color: C.ink, fontSize: 8, fontWeight: 700 }}>{piece.title}</Text><Text style={{ color: piece.block.contentType === "REQUIRES_INPUT" ? C.warning : C.body }}>{piece.content}</Text>{piece.index === 0 && piece.block.citations.map((citation, citationIndex) => <Text key={`${citationIndex}-${citation.reference}`} style={{ color: C.muted, fontSize: 7 }}>Source: {citation.reference}{citation.pageNumber ? ` | Page ${citation.pageNumber}` : ""} | {citation.quote}</Text>)}</Column>)}</Column></PageSection>;
  });
  pages.push(...contentPages);
  if (financial) {
    const totals = calculateProposalPricing(proposal.pricingItems);
    const groups = Array.from({ length: Math.max(1, Math.ceil(proposal.pricingItems.length / 8)) }, (_, index) => proposal.pricingItems.slice(index * 8, index * 8 + 8));
    groups.forEach((items, groupIndex) => {
      const rows = items.map(item => { const subtotal = lineSubtotalCents(item); const tax = subtotal !== null && item.taxPercent !== null ? Math.round(subtotal * item.taxPercent / 100) : null; const description = `${item.description || "[REQUIRES INPUT]"}${item.sourcePageNumber ? ` | Tender page ${item.sourcePageNumber}` : ""}${item.sourceQuote ? ` | Source: ${item.sourceQuote}` : ""}`; return [description, `${item.quantity ?? "[REQUIRES INPUT]"} ${item.unit}`, money(item.unitPrice), money(subtotal === null ? null : subtotal / 100), item.taxPercent === null ? "[REQUIRES INPUT]" : `${item.taxPercent}%`, money(tax === null ? null : tax / 100)]; });
      if (groupIndex === groups.length - 1) rows.push(["Subtotal (priced lines)", "", "", money(totals.subtotalCents / 100), "", ""], ["Tax (priced lines)", "", "", money(totals.taxCents / 100), "", ""], ["Grand total (priced lines)", "", "", money(totals.grandTotalCents / 100), "", ""]);
      pages.push(<PageSection key={`pricing-${groupIndex}`} title={groupIndex ? "Itemized quotation (continued)" : "Itemized financial quotation"}><TableBlock headers={[{ label: "Description", width: 125 }, { label: "Qty / unit", width: 70 }, { label: "Unit price", width: 75 }, { label: "Line total", width: 70 }, { label: "Tax %", width: 50 }, { label: "Tax amount", width: 70 }]} rows={rows} /></PageSection>);
    });
    pages.push(<PageSection key="commercial-review" title="Commercial notes"><Text style={{ color: C.muted, fontSize: 8 }}>Unpriced lines remain visibly marked as input required and are excluded from totals. Prices are user-entered. Review tax treatment and arithmetic before submission.</Text><Text style={{ color: C.body }}>Payment milestones and assumptions are reproduced from proposal sections above. Confirm them with the tender instructions before external use.</Text></PageSection>);
  }
  if (proposal.complianceMatrix.length) pages.push(...TablePages({ title: "Compliance matrix", rows: proposal.complianceMatrix.map(item => ({ label: `${item.complianceStatus} | ${item.requirement}`, value: `${val(item.companyResponse)} | Tender pages: ${item.tenderPageNumbers.join(", ") || "Not provided"} | Company evidence: ${item.supportingEvidence.map(row => `${row.documentName}, ${row.pageReference}`).join("; ") || "Not provided"}` })) }));
  pages.push(<PageSection key="signatory" title="Authorized signatory"><Text style={{ color: C.body }}>Name: [REQUIRES INPUT]</Text><Text style={{ color: C.body }}>Designation: [REQUIRES INPUT]</Text><Text style={{ color: C.body }}>Signature and date: [REQUIRES INPUT]</Text></PageSection>);
  return pages;
}

export function TenderScreeningDocument({ input }: { input: PdfReportRequest }) {
  const analysis = input.tender.analysis;
  const requirements = tenderRequirementGroups(analysis);
  const bodyPages: React.ReactNode[] = [
    ...TablePages({ title: "Tender and issuing organization", rows: [
      { label: "Tender title", value: val(analysis.generalInformation.tenderTitle.value) }, { label: "Tender reference", value: val(analysis.generalInformation.tenderReferenceNumber.value) }, { label: "Organization", value: val(analysis.generalInformation.issuingOrganization.value) }, { label: "Department", value: val(analysis.generalInformation.department.value) }, { label: "Location", value: val(analysis.generalInformation.location.value) }, { label: "Analyzed pages", value: `${input.tender.totalPages}` },
    ] }), ...TablePages({ title: "Important dates and financial requirements", rows: analysisRows(analysis) }),
  ];
  for (const group of requirements) bodyPages.push(...BulletPages({ title: group.title, items: group.items }));
  const observations = Object.entries(analysis.riskAnalysis).flatMap(([key, set]) => set.items.map(item => `${label(key)}: ${val(item.value)}${item.sourcePageNumbers.length ? ` (page ${item.sourcePageNumbers.join(", ")})` : ""}`));
  bodyPages.push(...BulletPages({ title: "Key observations and risk indicators", items: observations }));
  return <BrandDocument title="Tender Screening Report" kind="Screening" tender={input.tender} bodyPages={bodyPages} />;
}
export function EligibilityDocument({ input }: { input: PdfReportRequest }) {
  const result = input.eligibility!;
  const bodyPages = [...TablePages({ title: "Company information", rows: companyRows(input.company) }), ...TablePages({ title: "Tender details", rows: [{ label: "Tender", value: input.tender.title }, { label: "Reference", value: val(input.tender.reference) }, { label: "Assessment date", value: new Date(result.generatedAt).toLocaleDateString("en-IN", { dateStyle: "long" }) }] }), ...qualificationPages(result)];
  return <BrandDocument title="Eligibility Assessment Report" kind="Eligibility" tender={input.tender} bodyPages={bodyPages} />;
}
export function RiskIntelligenceDocument({ input }: { input: PdfReportRequest }) { return <BrandDocument title="Risk Intelligence Report" kind="Risk" tender={input.tender} bodyPages={riskPages(input.risk!)} />; }
export function TechnicalBidDocument({ input }: { input: PdfReportRequest }) {
  const bodyPages = [...TablePages({ title: "Company introduction", rows: [{ label: "Verification note", value: "Company profile information is user-supplied and is not independently verified." }, ...companyRows(input.company)] }), ...proposalPages(input.proposal!, false)];
  return <BrandDocument title="Technical Bid Proposal" kind="Technical Bid" tender={input.tender} bodyPages={bodyPages} />;
}
export function FinancialBidDocument({ input }: { input: PdfReportRequest }) {
  const bodyPages = [...TablePages({ title: "Commercial cover", rows: [{ label: "Company", value: input.company.basic.legalName || "Not provided" }, { label: "GSTIN", value: val(input.company.basic.gstin) }, { label: "Tender reference", value: val(input.tender.reference) }, { label: "Quotation currency", value: "INR" }, { label: "Approval status", value: input.proposal!.status }] }), ...proposalPages(input.proposal!, true)];
  return <BrandDocument title="Financial Bid Proposal" kind="Financial Bid" tender={input.tender} bodyPages={bodyPages} />;
}
export function CompleteBidPackageDocument({ input }: { input: PdfReportRequest }) {
  const bodyPages: React.ReactNode[] = [...TablePages({ title: "Package contents", rows: input.packageSections!.map((section, index) => ({ label: `${index + 1}. ${section.title}`, value: section.subtitle })) })];
  for (const section of input.packageSections!) bodyPages.push(...TablePages({ title: section.title, rows: section.rows }));
  bodyPages.push(<PageSection key="package-review" title="Package review"><Text style={{ color: C.body }}>This package combines the selected application records as of generation time. Review each source and confirm bid documents, terms, signatures, and approvals before submission.</Text></PageSection>);
  return <BrandDocument title="Complete Bid Package" kind="Bid Package" tender={input.tender} bodyPages={bodyPages} />;
}
