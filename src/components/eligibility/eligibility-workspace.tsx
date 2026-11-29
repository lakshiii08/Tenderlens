"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AlertCircle, ArrowUpRight, BadgeCheck, Building2, CheckCircle2, Clock3, FileText, LoaderCircle, SearchCheck, ShieldAlert } from "lucide-react";
import { loadCompanyProfile } from "@/lib/company-storage";
import { listTenderAnalyses } from "@/lib/tender-storage";
import type { CompanyProfile } from "@/types/company";
import type { SavedTenderAnalysis } from "@/types/saved-tender";
import { listEligibilityAssessments, saveEligibilityAssessment } from "@/lib/eligibility-storage";
import type { EligibilityResult, EligibilityStatus } from "@/lib/eligibility-engine";

type Filter = "ALL" | EligibilityStatus;

const statusColors: Record<EligibilityStatus, string> = {
  VERIFIED: "border-emerald-400/15 bg-emerald-400/[.08] text-emerald-300",
  NOT_MET: "border-rose-400/15 bg-rose-400/[.08] text-rose-300",
  MISSING: "border-neutral-400/15 bg-neutral-400/[.07] text-neutral-300",
  NEEDS_REVIEW: "border-amber-400/15 bg-amber-400/[.08] text-amber-200",
};
const outcomeColors: Record<EligibilityResult["overall"], { panel: string; icon: string; label: string }> = {
  ELIGIBLE: { panel: "border-emerald-400/15", icon: "bg-emerald-400/10 text-emerald-300", label: "text-emerald-300" },
  NOT_ELIGIBLE: { panel: "border-rose-400/15", icon: "bg-rose-400/10 text-rose-300", label: "text-rose-300" },
  NEEDS_VERIFICATION: { panel: "border-amber-400/15", icon: "bg-amber-400/10 text-amber-200", label: "text-amber-200" },
};

function outcomeLabel(overall: EligibilityResult["overall"]) {
  if (overall === "ELIGIBLE") return "ELIGIBLE";
  if (overall === "NOT_ELIGIBLE") return "NOT ELIGIBLE";
  return "NEEDS VERIFICATION";
}

export function EligibilityWorkspace() {
  const [profile, setProfile] = useState<CompanyProfile | null>(null);
  const [tenders, setTenders] = useState<SavedTenderAnalysis[]>([]);
  const [selectedTenderId, setSelectedTenderId] = useState("");
  const [selectedCompanyId, setSelectedCompanyId] = useState("");
  const [report, setReport] = useState<EligibilityResult | null>(null);
  const [filter, setFilter] = useState<Filter>("ALL");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [history, setHistory] = useState<Awaited<ReturnType<typeof listEligibilityAssessments>>>([]);

  useEffect(() => {
    void listEligibilityAssessments().then(setHistory).catch(() => setHistory([]));
    Promise.all([loadCompanyProfile(), listTenderAnalyses()]).then(([company, savedTenders]) => {
      setProfile(company);
      setSelectedCompanyId(company?.id ?? "");
      setTenders(savedTenders);
      setSelectedTenderId(savedTenders[0]?.id ?? "");
    }).catch(() => setError("TenderLens could not read local browser storage. Open Company Profile and Tender Analyzer to review saved data."));
  }, []);

  const selectedTender = tenders.find(tender => tender.id === selectedTenderId) ?? null;
  const findings = useMemo(() => report?.findings.filter(item => filter === "ALL" || item.status === filter) ?? [], [report, filter]);

  async function assess() {
    if (!profile || !selectedTender) return;
    setBusy(true);
    setError("");
    setReport(null);
    setFilter("ALL");
    try {
      const response = await fetch("/api/eligibility", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenderId: selectedTender.id, pageReferences: selectedTender.pageReferences, analysis: selectedTender.analysis, companyProfile: profile }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload?.error?.message ?? "Eligibility assessment failed.");
      setReport(payload.report as EligibilityResult);
      await saveEligibilityAssessment(selectedTender.id, payload.report as EligibilityResult);
      setHistory(await listEligibilityAssessments());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Eligibility assessment failed. Retry the request.");
    } finally { setBusy(false); }
  }

  const ResultIcon = report?.overall === "ELIGIBLE" ? CheckCircle2 : report?.overall === "NOT_ELIGIBLE" ? ShieldAlert : Clock3;

  return <div className="space-y-5">
    <section className="panel p-5 sm:p-6"><div className="grid gap-4 lg:grid-cols-[1fr_1fr_auto] lg:items-end"><label className="block"><span className="mb-1.5 flex items-center gap-1.5 text-[10px] font-medium text-neutral-400"><Building2 size={12}/> Company profile</span><select value={selectedCompanyId} onChange={event => { setSelectedCompanyId(event.target.value); setReport(null); }} className="h-10 w-full rounded-lg border border-white/[.08] bg-[#101010] px-3 text-[11px] text-neutral-200 outline-none"><option value="">No company profile</option>{profile && <option value={profile.id}>{profile.basic.legalName || "Unnamed company"}</option>}</select></label><label className="block"><span className="mb-1.5 flex items-center gap-1.5 text-[10px] font-medium text-neutral-400"><FileText size={12}/> Analyzed tender</span><select value={selectedTenderId} onChange={event => { setSelectedTenderId(event.target.value); setReport(null); }} className="h-10 w-full rounded-lg border border-white/[.08] bg-[#101010] px-3 text-[11px] text-neutral-200 outline-none"><option value="">Select an analyzed tender</option>{tenders.map(tender => <option key={tender.id} value={tender.id}>{tender.title}{tender.reference ? ` · ${tender.reference}` : ""}</option>)}</select></label><button type="button" onClick={assess} disabled={busy || !profile || !selectedTender || selectedCompanyId !== profile?.id} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-white text-black hover:bg-neutral-200 disabled:bg-neutral-500 disabled:text-neutral-300 px-4 text-[11px] font-semibold transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45">{busy ? <LoaderCircle size={14} className="animate-spin"/> : <SearchCheck size={14}/>} {busy ? "Comparing evidence…" : "Analyze eligibility"}</button></div>
      {(!profile || !tenders.length) && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300/15 bg-amber-300/[.04] p-3"><p className="text-[10px] leading-5 text-amber-100">{!profile ? "Create and save a company profile before assessment." : "No saved tender analysis is available. Analyze a tender PDF first."}</p><Link href={!profile ? "/company" : "/analyzer"} className="inline-flex items-center gap-1 text-[10px] font-semibold text-neutral-200">{!profile ? "Company Profile" : "Tender Analyzer"}<ArrowUpRight size={12}/></Link></div>}
    </section>

    {error && <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-400/20 bg-rose-400/[.06] p-3 text-[10px] leading-5 text-rose-200"><AlertCircle size={14} className="mt-0.5 shrink-0"/>{error}</div>}
    {busy && <section className="panel animate-pulse p-7"><div className="mx-auto max-w-md text-center"><LoaderCircle size={22} className="mx-auto animate-spin text-neutral-300"/><p className="mt-3 text-[11px] font-medium text-neutral-200">Comparing tender requirements with company evidence</p><p className="mt-1 text-[10px] text-neutral-500">Checking mandatory conditions, document text, page references, and suitability separately.</p></div></section>}

    {report && <>
      <section className={`panel ${outcomeColors[report.overall].panel} bg-gradient-to-br from-white/[.025] to-transparent p-5 sm:p-6`}>
        <div className="flex flex-wrap items-start justify-between gap-5"><div className="flex items-start gap-3"><span className={`grid h-10 w-10 place-items-center rounded-xl ${outcomeColors[report.overall].icon}`}><ResultIcon size={19}/></span><div><p className={`text-[10px] font-bold uppercase tracking-widest ${outcomeColors[report.overall].label}`}>Mandatory eligibility result</p><h2 className="mt-1 text-xl font-semibold text-neutral-100">{outcomeLabel(report.overall)}</h2><p className="mt-1 text-[10px] text-neutral-400">{report.company.legalName} · {report.tender.title}{report.tender.reference ? ` · ${report.tender.reference}` : ""}</p></div></div><div className="min-w-36 rounded-xl border border-white/[.07] bg-black/15 p-3 text-right"><span className="text-[10px] uppercase tracking-wider text-neutral-500">Suitability score</span><p className="mt-1 text-2xl font-semibold text-neutral-200">{report.suitability.assessedRequirements ? report.suitability.score : "—"}{report.suitability.assessedRequirements > 0 && <span className="text-sm text-neutral-300/60">/100</span>}</p><p className="mt-1 text-[10px] text-neutral-500">{report.suitability.assessedRequirements ? "Non-mandatory requirements only" : "No explicit non-mandatory criteria"}</p></div></div>
        <div className="mt-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">{[["Mandatory candidates", report.mandatory.total, "text-neutral-200"], ["Verified", report.mandatory.verified, "text-emerald-300"], ["Failed", report.mandatory.failed, "text-rose-300"], ["Missing / review", report.mandatory.missing + report.mandatory.needsReview, "text-amber-200"], ["Status unclear", report.mandatory.unclassified, "text-amber-200"]].map(([title, value, color]) => <div key={String(title)} className="rounded-lg border border-white/[.06] bg-black/10 p-3"><span className="text-[10px] text-neutral-500">{title}</span><p className={`mt-1 text-lg font-semibold ${color}`}>{value}</p></div>)}</div>
        {report.overall === "NOT_ELIGIBLE" && <p className="mt-4 rounded-lg border border-rose-300/15 bg-rose-300/[.05] p-3 text-[10px] leading-5 text-rose-100">A failed mandatory condition makes this company not eligible. The suitability score cannot override that result.</p>}
      </section>

      <div className="grid gap-5 xl:grid-cols-[1.15fr_.85fr]">
        <section className="panel overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.06] p-5"><div><h2 className="text-[12px] font-semibold text-neutral-200">Requirement comparison</h2><p className="mt-1 text-[10px] text-neutral-500">Every result retains tender and company source references.</p></div><select aria-label="Filter requirements" value={filter} onChange={event => setFilter(event.target.value as Filter)} className="h-8 rounded-lg border border-white/[.08] bg-[#101010] px-2.5 text-[10px] text-neutral-300"><option value="ALL">All statuses</option><option value="VERIFIED">VERIFIED</option><option value="NOT_MET">NOT_MET</option><option value="MISSING">MISSING</option><option value="NEEDS_REVIEW">NEEDS_REVIEW</option></select></div>
          <div className="max-h-[740px] space-y-2 overflow-y-auto p-4">{findings.length ? findings.map(finding => <details key={finding.id} className="group rounded-xl border border-white/[.06] bg-white/[.015]"><summary className="flex cursor-pointer list-none flex-wrap items-start gap-3 p-3"><span className={`mt-0.5 rounded-full border px-2 py-1 text-[9px] font-bold ${statusColors[finding.status]}`}>{finding.status}</span><span className="min-w-0 flex-1"><b className="block text-[11px] font-medium text-neutral-200">{finding.title}{finding.mandatory === true ? <i className="ml-1.5 text-[9px] font-semibold uppercase tracking-wide text-rose-300">Mandatory</i> : finding.mandatory === null ? <i className="ml-1.5 text-[9px] font-medium text-amber-300">Mandatory status unclear</i> : null}</b><small className="mt-1 block text-[10px] leading-4 text-neutral-500">{finding.requirement}</small></span><span className="text-[10px] text-neutral-600">{finding.weight} wt</span></summary><div className="space-y-3 border-t border-white/[.05] px-3 pb-3 pt-3"><p className="text-[10px] leading-5 text-neutral-400">{finding.explanation}</p><div className="grid gap-2 md:grid-cols-2"><div className="rounded-lg border border-white/[.05] bg-black/10 p-3"><p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-200">Tender evidence</p>{finding.tenderSource.clause && <blockquote className="border-l border-neutral-300/40 pl-2 text-[10px] italic leading-4 text-neutral-300">“{finding.tenderSource.clause}”</blockquote>}<p className="mt-2 text-[10px] text-neutral-500">{finding.tenderSource.pages.join(", ") || "Page reference unavailable"}</p></div><div className="rounded-lg border border-white/[.05] bg-black/10 p-3"><p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-200">Company information</p><p className="text-[10px] leading-4 text-neutral-300">{finding.companyInformation ?? "Not provided"}</p>{finding.companyEvidence.map((evidence, index) => <div key={`${evidence.documentName}-${index}`} className="mt-2 border-t border-white/[.05] pt-2"><p className="text-[10px] text-neutral-200">{evidence.documentName} · {evidence.pageReference}</p><p className="mt-1 text-[10px] italic leading-4 text-neutral-400">“{evidence.quote}”</p></div>)}</div></div></div></details>) : <div className="py-10 text-center text-[10px] text-neutral-500">No requirements match this filter.</div>}</div>
        </section>
        <div className="space-y-5"><section className="panel p-5"><div className="mb-3 flex items-center gap-2"><AlertCircle size={14} className="text-amber-200"/><h2 className="text-[11px] font-semibold text-neutral-200">Missing documents</h2></div>{report.missingDocuments.length ? <ul className="space-y-2">{report.missingDocuments.map(item => <li key={item} className="rounded-lg border border-amber-300/[.08] bg-amber-300/[.025] p-2.5 text-[10px] leading-4 text-neutral-400">{item}</li>)}</ul> : <p className="text-[10px] text-neutral-500">No missing company evidence found.</p>}</section>
          <section className="panel p-5"><div className="mb-3 flex items-center gap-2"><ShieldAlert size={14} className="text-rose-300"/><h2 className="text-[11px] font-semibold text-neutral-200">Failed mandatory requirements</h2></div>{report.failedMandatoryRequirements.length ? <ul className="space-y-2">{report.failedMandatoryRequirements.map(item => <li key={item} className="rounded-lg border border-rose-300/[.08] bg-rose-300/[.025] p-2.5 text-[10px] text-rose-100">{item}</li>)}</ul> : <p className="text-[10px] text-neutral-500">No verified mandatory failure was found.</p>}</section>
          <section className="panel p-5"><div className="mb-3 flex items-center gap-2"><BadgeCheck size={14} className="text-neutral-300"/><h2 className="text-[11px] font-semibold text-neutral-200">Recommendations</h2></div>{report.recommendations.length ? <ul className="space-y-2">{report.recommendations.map(item => <li key={item} className="flex gap-2 text-[10px] leading-5 text-neutral-400"><span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-neutral-300"/>{item}</li>)}</ul> : <p className="text-[10px] text-neutral-500">No recommendations are available.</p>}</section>
          <section className="panel p-5"><div className="mb-3 flex items-center gap-2"><FileText size={14} className="text-neutral-400"/><h2 className="text-[11px] font-semibold text-neutral-200">Report ready</h2></div><p className="text-[10px] leading-5 text-neutral-500">Company details, tender clauses, evidence references, mandatory results, suitability, gaps, and final outcome are available as structured report data for future PDF generation.</p><p className="mt-2 text-[10px] text-neutral-600">Assessed {new Date(report.generatedAt).toLocaleString()}</p></section>
        </div>
      </div>
    </>}

    {!report && !busy && profile && tenders.length > 0 && <section className="panel flex min-h-44 flex-col items-center justify-center p-6 text-center"><span className="grid h-10 w-10 place-items-center rounded-xl bg-neutral-400/[.08] text-neutral-200"><SearchCheck size={18}/></span><h2 className="mt-3 text-[11px] font-semibold text-neutral-200">Evidence-based qualification check</h2><p className="mt-1 max-w-lg text-[10px] leading-5 text-neutral-500">Tender clauses come from your saved AI analysis. Company claims without matching source documents remain missing or need review; uploaded text is not treated as authenticated.</p></section>}
    {history.length > 0 && <section className="panel p-5"><div className="mb-3"><h2 className="text-[11px] font-semibold text-neutral-200">Assessment history</h2><p className="mt-1 text-[10px] text-neutral-500">Recent saved eligibility results</p></div><div className="space-y-2">{history.slice(0, 8).map(item => <div key={item.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-white/[.05] p-3"><span className="min-w-0 flex-1"><b className="block truncate text-[10px] font-medium text-neutral-200">{item.report.tender.title}</b><small className="mt-1 block text-[10px] text-neutral-500">{item.report.company.legalName} · {new Date(item.createdAt).toLocaleString()}</small></span><span className="text-[10px] font-semibold text-neutral-300">{item.status.replaceAll("_", " ")}</span><span className="text-[10px] text-neutral-200">{item.score === null ? "—" : `${item.score}/100`}</span></div>)}</div></section>}
  </div>;
}
