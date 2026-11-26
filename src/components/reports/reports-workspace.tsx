"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, FileText, LoaderCircle, RefreshCw, ShieldCheck } from "lucide-react";
import { PageTitle } from "@/components/ui";
import { listTenderAnalyses } from "@/lib/tender-storage";
import { loadCompanyProfile } from "@/lib/company-storage";
import { listRiskAnalyses } from "@/lib/risk-storage";
import { listProposals } from "@/lib/proposal-storage";
import { calculateProposalPricing, lineSubtotalCents } from "@/lib/proposal-pricing";
import { emptyCompanyProfile, type CompanyProfile } from "@/types/company";
import type { SavedTenderAnalysis } from "@/types/saved-tender";
import type { RiskAnalysisResult } from "@/types/risk-analysis";
import type { EligibilityResult } from "@/types/eligibility";
import type { ProposalDraft } from "@/types/proposal";
import type { PdfReportRequest, PdfReportType } from "@/types/pdf-report";

const documentTypes: Array<{ value: PdfReportType; label: string; description: string }> = [
  { value: "SCREENING", label: "Tender screening report", description: "Tender overview, financial requirements, specifications, eligibility and observations." },
  { value: "ELIGIBILITY", label: "Eligibility assessment report", description: "Company evidence, mandatory conditions, gaps and suitability score." },
  { value: "RISK", label: "Risk intelligence report", description: "Overall and category scores, risk findings, tender clauses and mitigations." },
  { value: "TECHNICAL_BID", label: "Technical bid proposal", description: "Saved technical proposal, sources, company details and compliance matrix." },
  { value: "FINANCIAL_BID", label: "Financial bid proposal", description: "Saved quotation with manually entered prices and calculated totals." },
  { value: "COMPLETE_BID_PACKAGE", label: "Complete bid package", description: "Combine selected reports and approved proposal documents into one PDF." },
];
type RiskSaved = Awaited<ReturnType<typeof listRiskAnalyses>>[number];
const formatAmount = (cents: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(cents / 100);

export function ReportsWorkspace() {
  const [tenders, setTenders] = useState<SavedTenderAnalysis[]>([]);
  const [company, setCompany] = useState<CompanyProfile>(emptyCompanyProfile());
  const [risks, setRisks] = useState<RiskSaved[]>([]);
  const [proposals, setProposals] = useState<ProposalDraft[]>([]);
  const [tenderId, setTenderId] = useState("");
  const [type, setType] = useState<PdfReportType>("SCREENING");
  const [proposalId, setProposalId] = useState("");
  const [riskId, setRiskId] = useState("");
  const [packageScreening, setPackageScreening] = useState(true);
  const [packageEligibility, setPackageEligibility] = useState(true);
  const [packageRisk, setPackageRisk] = useState(false);
  const [packageProposalIds, setPackageProposalIds] = useState<string[]>([]);
  const [eligibility, setEligibility] = useState<EligibilityResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pdf, setPdf] = useState<Blob | null>(null);
  const [filename, setFilename] = useState("");
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);

  useEffect(() => {
    Promise.all([listTenderAnalyses(), loadCompanyProfile(), listRiskAnalyses(), listProposals()]).then(([savedTenders, profile, savedRisks, savedProposals]) => {
      setTenders(savedTenders); setCompany(profile ?? emptyCompanyProfile()); setRisks(savedRisks); setProposals(savedProposals);
      setTenderId(savedTenders[0]?.id ?? "");
      setRiskId(savedRisks.find(item => item.tenderId === savedTenders[0]?.id)?.id ?? "");
      setProposalId(savedProposals[0]?.id ?? "");
      setPackageProposalIds(savedProposals.filter(item => item.status === "APPROVED").map(item => item.id));
    }).catch(() => setError("TenderLens could not read report sources from this browser. Check local storage permissions and reload."))
      .finally(() => setLoading(false));
  }, []);

  const tender = tenders.find(item => item.id === tenderId) ?? null;
  const riskCandidates = risks.filter(item => item.tenderId === tenderId);
  const riskRecord = riskCandidates.find(item => item.id === riskId) ?? riskCandidates[0] ?? null;
  const risk = riskRecord?.report ?? null;
  const selectedProposal = proposals.find(item => item.id === proposalId && item.tenderId === tenderId && item.companyId === company.id) ?? null;
  const approvedProposals = useMemo(() => proposals.filter(item => item.status === "APPROVED" && item.tenderId === tenderId && item.companyId === company.id), [proposals, tenderId, company.id]);
  const selectedDocument = documentTypes.find(item => item.value === type)!;

  function clearPreview() { setPdf(null); setEligibility(null); setError(""); setNotice(""); setPage(1); }

  async function resolveEligibility(): Promise<EligibilityResult> {
    if (!tender) throw new Error("Select a saved tender first.");
    if (eligibility?.tender.id === tender.id && eligibility.company.id === company.id) return eligibility;
    const response = await fetch("/api/eligibility", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tenderId: tender.id, pageReferences: tender.pageReferences, analysis: tender.analysis, companyProfile: company }) });
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data?.error?.message ?? "Eligibility assessment could not be prepared.");
    setEligibility(data.report as EligibilityResult);
    return data.report as EligibilityResult;
  }

  function buildPackageSections(input: { assessment: EligibilityResult | null; selectedRisk: RiskAnalysisResult | null }) {
    if (!tender) return [];
    const sections: NonNullable<PdfReportRequest["packageSections"]> = [];
    if (packageScreening) {
      const analysis = tender.analysis;
      const rows = Object.entries(analysis.generalInformation).map(([key, value]) => ({ label: key.replace(/[A-Z]/g, match => ` ${match.toLowerCase()}`), value: value.value || "Not provided" }));
      Object.entries(analysis.financialRequirements).forEach(([key, value]) => {
        const data = "items" in value ? value.items.map(item => item.value || "Not provided").join("; ") : value.value || "Not provided";
        rows.push({ label: key.replace(/[A-Z]/g, match => ` ${match.toLowerCase()}`), value: data || "Not provided" });
      });
      sections.push({ title: "Tender screening report", subtitle: `${tender.title} | ${tender.reference ?? "Reference not provided"}`, rows });
    }
    if (packageEligibility && input.assessment) sections.push({ title: "Eligibility assessment", subtitle: `Overall: ${input.assessment.overall} | Suitability: ${input.assessment.suitability.assessedRequirements ? `${input.assessment.suitability.score}/100` : "Not scored"}`, rows: input.assessment.findings.map(item => ({ label: `${item.status} | ${item.requirement}`, value: `${item.explanation} | Tender pages: ${item.tenderSource.pageNumbers.join(", ") || "Not provided"} | Evidence: ${item.companyEvidence.map(source => `${source.documentName}, ${source.pageReference}`).join("; ") || "Not provided"}` })) });
    if (packageRisk && input.selectedRisk) sections.push({ title: "Risk intelligence report", subtitle: `Overall score ${input.selectedRisk.scores.overall}/100 | ${input.selectedRisk.summary}`, rows: input.selectedRisk.findings.map(item => ({ label: `${item.severity} | ${item.title}`, value: `${item.description} | Source: ${item.sourceReferences.map(source => `Page ${source.pageNumber}: ${source.supportingQuotation}`).join("; ")} | Mitigation: ${item.recommendedMitigation}` })) });
    for (const proposal of approvedProposals.filter(item => packageProposalIds.includes(item.id))) {
      const pricing = proposal.pricingItems.map(item => {
        const subtotal = lineSubtotalCents(item);
        const tax = subtotal !== null && item.taxPercent !== null ? Math.round(subtotal * item.taxPercent / 100) : null;
        return { label: item.description || "Unspecified line", value: `Quantity ${item.quantity ?? "[REQUIRES INPUT]"} ${item.unit}; unit price ${item.unitPrice === null ? "[REQUIRES INPUT]" : formatAmount(Math.round(item.unitPrice * 100))}; line total ${subtotal === null ? "[REQUIRES INPUT]" : formatAmount(subtotal)}; tax ${item.taxPercent ?? "[REQUIRES INPUT]"}% / ${tax === null ? "[REQUIRES INPUT]" : formatAmount(tax)}` };
      });
      const totals = calculateProposalPricing(proposal.pricingItems);
      sections.push({ title: `${proposal.proposalType.replaceAll("_", " ")} - ${proposal.title}`, subtitle: `Approved proposal | ${proposal.companyName}`, rows: [
        ...proposal.sections.flatMap(section => section.blocks.map(block => ({ label: section.title, value: block.content }))),
        ...pricing,
        ...(proposal.proposalType === "FINANCIAL" ? [
          { label: "Subtotal (priced lines)", value: formatAmount(totals.subtotalCents) },
          { label: "Tax (priced lines)", value: formatAmount(totals.taxCents) },
          { label: "Grand total (priced lines)", value: formatAmount(totals.grandTotalCents) },
        ] : []),
        ...proposal.complianceMatrix.map(item => ({ label: `${item.complianceStatus}: ${item.requirement}`, value: item.explanation })),
      ] });
    }
    return sections;
  }

  async function generate() {
    if (!tender) { setError("Analyze and save a tender before generating its reports."); return; }
    setRendering(true); setError(""); setNotice("");
    try {
      let assessment: EligibilityResult | null = eligibility;
      if (["ELIGIBILITY", "TECHNICAL_BID", "FINANCIAL_BID"].includes(type) || (type === "COMPLETE_BID_PACKAGE" && packageEligibility)) assessment = await resolveEligibility();
      if (type === "RISK" && !risk) throw new Error("Run a risk assessment for this tender before generating the report.");
      if (type === "TECHNICAL_BID" && selectedProposal?.proposalType !== "TECHNICAL") throw new Error("Select a saved technical proposal for the selected tender and company.");
      if (type === "FINANCIAL_BID" && selectedProposal?.proposalType !== "FINANCIAL") throw new Error("Select a saved financial proposal for the selected tender and company.");
      const packageSections = type === "COMPLETE_BID_PACKAGE" ? buildPackageSections({ assessment, selectedRisk: risk }) : undefined;
      if (type === "COMPLETE_BID_PACKAGE" && (!packageSections?.length || (!packageScreening && !packageEligibility && !packageRisk && !packageProposalIds.length))) throw new Error("Select at least one report or approved proposal to include.");
      const body: PdfReportRequest = {
        type, tenderId: tender.id,
        tender: { id: tender.id, title: tender.title, reference: tender.reference, analyzedAt: tender.analyzedAt, totalPages: tender.pages?.length ?? 0, analysis: tender.analysis },
        company, eligibility: assessment, risk, proposal: type === "TECHNICAL_BID" || type === "FINANCIAL_BID" ? selectedProposal : null,
        ...(packageSections ? { packageSections } : {}),
      };
      const response = await fetch("/api/reports/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok) { const result = await response.json().catch(() => null); throw new Error(result?.error?.message ?? "The selected PDF could not be generated."); }
      const blob = await response.blob();
      if (blob.type !== "application/pdf" || blob.size < 500) throw new Error("The PDF renderer returned an invalid or empty document.");
      setPdf(blob); setFilename(response.headers.get("X-Report-Filename") ?? `tenderlens-${type.toLowerCase()}.pdf`); setPage(1); setZoom(100);
      const diagnostics = Number(response.headers.get("X-Hyper-Elements-Diagnostics") ?? 0);
      setNotice(`PDF preview is ready. The download uses this exact rendered file.${diagnostics ? ` Hyper Elements reported ${diagnostics} rendering note(s); review the PDF carefully.` : ""} Review source values and approvals before sharing.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "PDF generation failed."); }
    finally { setRendering(false); }
  }

  const objectUrl = useMemo(() => pdf ? URL.createObjectURL(pdf) : "", [pdf]);
  useEffect(() => () => { if (objectUrl) URL.revokeObjectURL(objectUrl); }, [objectUrl]);
  const pdfSource = objectUrl ? `${objectUrl}#page=${page}&zoom=${zoom}&toolbar=1&navpanes=1` : "";
  function download() {
    if (!pdf) return;
    const anchor = document.createElement("a"); anchor.href = objectUrl; anchor.download = filename; anchor.click();
  }

  if (loading) return <div className="panel flex min-h-64 items-center justify-center text-[10px] text-slate-400"><LoaderCircle size={16} className="mr-2 animate-spin text-indigo-300"/>Loading report sources…</div>;
  return <div className="space-y-5">
    <PageTitle eyebrow="Hyper Elements document engine" title="PDF Reports" description="Create source-backed procurement reports and bid packages from saved TenderLens records. Preview and download share the same rendered PDF."/>
    <section className="panel p-5 sm:p-6"><div className="mb-4 flex items-start gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-indigo-300/15 bg-indigo-400/[.07] text-indigo-200"><FileText size={16}/></span><div><h2 className="text-[12px] font-semibold text-slate-100">Configure document</h2><p className="mt-1 text-[9px] leading-4 text-slate-500">Source data comes from this browser&apos;s analyzed tender, company profile, eligibility and risk assessments, and saved proposals.</p></div></div>
      <div className="grid gap-3 md:grid-cols-3"><label className="block text-[9px] text-slate-500">Document type<select value={type} onChange={event => { clearPreview(); setType(event.target.value as PdfReportType); }} className="mt-1.5 h-10 w-full rounded-lg border border-white/[.08] bg-[#0b0d15] px-3 text-[10px] text-slate-200">{documentTypes.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label><label className="block text-[9px] text-slate-500">Tender<select value={tenderId} onChange={event => { clearPreview(); setTenderId(event.target.value); }} className="mt-1.5 h-10 w-full rounded-lg border border-white/[.08] bg-[#0b0d15] px-3 text-[10px] text-slate-200">{tenders.length ? tenders.map(item => <option key={item.id} value={item.id}>{item.title} {item.reference ? `· ${item.reference}` : ""}</option>) : <option value="">No saved tenders</option>}</select></label><div className="block text-[9px] text-slate-500">Company profile<div className="mt-1.5 flex h-10 items-center justify-between gap-2 rounded-lg border border-white/[.08] bg-[#0b0d15] px-3 text-[10px] text-slate-200"><span className="truncate">{company.basic.legalName || "Current profile · details not provided"}</span><a href="/company" className="shrink-0 text-[9px] text-indigo-300 hover:text-indigo-200">Edit profile</a></div></div></div>
      <p className="mt-3 text-[9px] text-slate-500">{selectedDocument.description} <span className="text-slate-600">Current company: {company.basic.legalName || "Not provided"}</span></p>
      {(type === "TECHNICAL_BID" || type === "FINANCIAL_BID") && <label className="mt-3 block max-w-xl text-[9px] text-slate-500">Saved proposal<select value={proposalId} onChange={event => { clearPreview(); setProposalId(event.target.value); }} className="mt-1.5 h-10 w-full rounded-lg border border-white/[.08] bg-[#0b0d15] px-3 text-[10px] text-slate-200"><option value="">Select a proposal</option>{proposals.filter(item => item.tenderId === tenderId && item.companyId === company.id && item.proposalType === (type === "TECHNICAL_BID" ? "TECHNICAL" : "FINANCIAL")).map(item => <option key={item.id} value={item.id}>{item.title} · {item.status}</option>)}</select></label>}
      {(type === "RISK" || type === "COMPLETE_BID_PACKAGE") && riskCandidates.length > 1 && <label className="mt-3 block max-w-xl text-[9px] text-slate-500">Risk analysis<select value={riskRecord?.id ?? ""} onChange={event => { clearPreview(); setRiskId(event.target.value); }} className="mt-1.5 h-10 w-full rounded-lg border border-white/[.08] bg-[#0b0d15] px-3 text-[10px] text-slate-200">{riskCandidates.map(item => <option key={item.id} value={item.id}>{new Date(item.report.generatedAt).toLocaleString()} · score {item.report.scores.overall}/100</option>)}</select></label>}
      {type === "COMPLETE_BID_PACKAGE" && <div className="mt-4 rounded-xl border border-white/[.06] bg-white/[.015] p-4"><h3 className="mb-3 text-[10px] font-semibold text-slate-200">Choose documents to combine</h3><div className="grid gap-2 sm:grid-cols-2">{[[packageScreening, setPackageScreening, "Tender screening report"], [packageEligibility, setPackageEligibility, "Eligibility assessment"], [packageRisk, setPackageRisk, `Risk report${risk ? " · available" : " · not analyzed"}`]].map(([checked, setter, text]) => <label key={String(text)} className="flex items-center gap-2 text-[9px] text-slate-400"><input type="checkbox" checked={checked as boolean} onChange={event => { clearPreview(); (setter as (value: boolean) => void)(event.target.checked); }} className="accent-indigo-400"/>{text as string}</label>)}{approvedProposals.map(item => <label key={item.id} className="flex items-center gap-2 text-[9px] text-slate-400"><input type="checkbox" checked={packageProposalIds.includes(item.id)} onChange={event => { clearPreview(); setPackageProposalIds(current => event.target.checked ? [...current, item.id] : current.filter(id => id !== item.id)); }} className="accent-indigo-400"/>{item.proposalType.replaceAll("_", " ")} · {item.title}</label>)}</div><p className="mt-3 text-[8px] text-slate-600">Only proposals marked approved are offered for package inclusion.</p></div>}
      {tender && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[.05] bg-white/[.015] px-3 py-2.5"><div className="flex items-center gap-2 text-[9px] text-slate-400"><ShieldCheck size={13} className="text-indigo-300"/>Sources: {tender.pages?.length ?? 0} archived tender pages · {risk ? "risk report available" : "risk report unavailable"} · {proposals.filter(item => item.tenderId === tender.id).length} saved proposals</div><button type="button" disabled={rendering || !tenders.length} onClick={() => void generate()} className="inline-flex h-9 items-center gap-2 rounded-lg bg-indigo-500 px-4 text-[9px] font-semibold text-white transition hover:bg-indigo-400 disabled:opacity-50">{rendering ? <LoaderCircle size={13} className="animate-spin"/> : <RefreshCw size={13}/>} {pdf ? "Regenerate PDF" : "Generate preview"}</button></div>}
    </section>
    {error && <div role="alert" className="rounded-lg border border-rose-300/15 bg-rose-400/[.05] px-4 py-3 text-[9px] text-rose-200">{error}</div>}
    {notice && <div role="status" className="rounded-lg border border-indigo-300/15 bg-indigo-400/[.04] px-4 py-3 text-[9px] text-indigo-100">{notice}</div>}
    {!tenders.length && <section className="panel p-8 text-center"><p className="text-[11px] font-semibold text-slate-200">No analyzed tender data yet</p><p className="mt-1 text-[9px] text-slate-500">Analyze and save a tender before creating a report.</p></section>}
    {pdf && <section className="panel overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.06] p-3"><div><h2 className="text-[10px] font-semibold text-slate-200">Rendered document preview</h2><p className="mt-1 text-[8px] text-slate-600">Use the PDF viewer controls for page navigation. Zoom can also be adjusted here.</p></div><div className="flex items-center gap-2"><label className="text-[8px] text-slate-500">Page<input type="number" min={1} value={page} onChange={event => setPage(Math.max(1, Number(event.target.value) || 1))} className="ml-1 w-14 rounded border border-white/[.08] bg-white/[.03] px-2 py-1 text-slate-200"/></label><label className="text-[8px] text-slate-500">Zoom<select value={zoom} onChange={event => setZoom(Number(event.target.value))} className="ml-1 rounded border border-white/[.08] bg-[#0b0d15] px-2 py-1 text-slate-200"><option value={75}>75%</option><option value={90}>90%</option><option value={100}>100%</option><option value={125}>125%</option><option value={150}>150%</option></select></label><button type="button" onClick={download} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-indigo-300/15 bg-indigo-400/[.05] px-3 text-[8px] font-medium text-indigo-100 hover:bg-indigo-400/[.1]"><Download size={12}/>Download PDF</button></div></div><iframe title="Generated TenderLens PDF preview" src={pdfSource} className="h-[75vh] min-h-[540px] w-full bg-slate-900"/></section>}
    <p className="text-center text-[8px] text-slate-600">Generated reports are working documents. Human review is required before sharing or bid submission.</p>
  </div>;
}
