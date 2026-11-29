"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowUpRight, BadgeCheck, BrainCircuit, Gauge, LoaderCircle, Scale, ShieldAlert, TrendingUp } from "lucide-react";
import { loadCompanyProfile } from "@/lib/company-storage";
import { listTenderAnalyses } from "@/lib/tender-storage";
import { listRiskAnalyses, saveRiskAnalysis, type SavedRiskAnalysis } from "@/lib/risk-storage";
import type { SavedTenderAnalysis } from "@/types/saved-tender";
import type { CompanyProfile } from "@/types/company";
import type { EligibilityResult } from "@/lib/eligibility-engine";
import type { RiskAnalysisResult, RiskCategory, RiskLikelihood, RiskSeverity } from "@/types/risk-analysis";

type SeverityFilter = "ALL" | RiskSeverity;
const severityOrder: Record<RiskSeverity, number> = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 };
const likelihoodOrder: RiskLikelihood[] = ["HIGH", "MEDIUM", "LOW"];
const severityOrderAscending: RiskSeverity[] = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];
const severityStyle: Record<RiskSeverity, string> = {
  CRITICAL: "border-red-300/20 bg-red-400/[.11] text-red-200",
  HIGH: "border-rose-300/20 bg-rose-400/[.09] text-rose-200",
  MEDIUM: "border-amber-300/20 bg-amber-300/[.08] text-amber-100",
  LOW: "border-emerald-300/15 bg-emerald-300/[.07] text-emerald-200",
};
const categoryTitle: Record<RiskCategory, string> = {
  FINANCIAL: "Financial",
  LEGAL_CONTRACTUAL: "Legal & contractual",
  OPERATIONAL: "Operational",
  TECHNICAL: "Technical",
  COMPLIANCE: "Compliance",
};
const categoryFields: Array<{ category: RiskCategory; score: "financial" | "legal" | "operational" | "technical" | "compliance" }> = [
  { category: "FINANCIAL", score: "financial" }, { category: "LEGAL_CONTRACTUAL", score: "legal" },
  { category: "OPERATIONAL", score: "operational" }, { category: "TECHNICAL", score: "technical" }, { category: "COMPLIANCE", score: "compliance" },
];

function ScoreMeter({ title, score }: { title: string; score: number }) {
  const tint = score >= 70 ? "from-rose-400 to-red-400" : score >= 40 ? "from-amber-300 to-orange-400" : "from-emerald-300 to-teal-400";
  return <div className="rounded-xl border border-white/[.06] bg-white/[.015] p-3"><div className="flex items-center justify-between gap-2"><span className="text-[10px] text-neutral-400">{title}</span><b className="text-[11px] text-neutral-200">{score}</b></div><div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[.07]"><div className={`h-full rounded-full bg-gradient-to-r ${tint} transition-[width] duration-700`} style={{ width: `${score}%` }}/></div></div>;
}

export function RiskDashboard() {
  const [tenders, setTenders] = useState<SavedTenderAnalysis[]>([]);
  const [savedRisks, setSavedRisks] = useState<SavedRiskAnalysis[]>([]);
  const [profile, setProfile] = useState<CompanyProfile | null>(null);
  const [selectedTenderId, setSelectedTenderId] = useState("");
  const [compareRiskId, setCompareRiskId] = useState("");
  const [report, setReport] = useState<RiskAnalysisResult | null>(null);
  const [eligibility, setEligibility] = useState<EligibilityResult | null>(null);
  const [filter, setFilter] = useState<SeverityFilter>("ALL");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [saveWarning, setSaveWarning] = useState("");

  useEffect(() => {
    Promise.all([listTenderAnalyses(), listRiskAnalyses(), loadCompanyProfile()]).then(([savedTenders, risks, company]) => {
      setTenders(savedTenders);
      setSavedRisks(risks);
      setProfile(company);
      setSelectedTenderId(savedTenders[0]?.id ?? "");
    }).catch(() => setError("TenderLens could not load local analysis storage in this browser."));
  }, []);

  const selectedTender = tenders.find(tender => tender.id === selectedTenderId) ?? null;
  const comparedRisk = savedRisks.find(saved => saved.id === compareRiskId)?.report ?? null;
  const filteredRisks = useMemo(() => report?.findings.filter(finding => filter === "ALL" || finding.severity === filter).sort((a, b) => severityOrder[b.severity] - severityOrder[a.severity] || b.riskScore - a.riskScore) ?? [], [report, filter]);
  const disqualificationConditions = selectedTender?.analysis.eligibilityRequirements.disqualificationConditions.items ?? [];

  async function runAnalysis() {
    if (!selectedTender?.pages?.length || !selectedTender.extractionComplete) return;
    setLoading(true);
    setError("");
    setSaveWarning("");
    setReport(null);
    setEligibility(null);
    setFilter("ALL");
    try {
      const riskResponse = await fetch("/api/risk-analysis", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenderId: selectedTender.id, analysis: selectedTender.analysis, pages: selectedTender.pages }),
      });
      const riskPayload = await riskResponse.json();
      if (!riskResponse.ok || !riskPayload.ok) throw new Error(riskPayload?.error?.message ?? "Risk analysis failed.");
      const result = riskPayload.report as RiskAnalysisResult;
      setReport(result);
      const savedRisk: SavedRiskAnalysis = { id: crypto.randomUUID(), tenderId: selectedTender.id, report: result };
      try {
        await saveRiskAnalysis(savedRisk);
        setSavedRisks(current => [savedRisk, ...current]);
        setCompareRiskId(current => current || savedRisk.id);
      } catch { setSaveWarning("Risk analysis completed but could not be saved in this browser; compare and review it before leaving the page."); }

      if (profile) {
        try {
          const response = await fetch("/api/eligibility", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tenderId: selectedTender.id, pageReferences: selectedTender.pageReferences, analysis: selectedTender.analysis, companyProfile: profile }) });
          const payload = await response.json();
          if (response.ok && payload.ok) setEligibility(payload.report as EligibilityResult);
        } catch { /* Eligibility remains a separate metric and does not block risk results. */ }
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Risk analysis failed. Retry the request.");
    } finally { setLoading(false); }
  }

  const allSourcePages = selectedTender?.pages?.length ?? 0;
  const canRun = !!selectedTender?.pages?.length && !!selectedTender.extractionComplete && !loading;
  const criticalFindings = report?.findings.filter(finding => finding.severity === "CRITICAL") ?? [];

  return <div className="space-y-5">
    <section className="panel p-5 sm:p-6"><div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end"><label className="block"><span className="mb-1.5 block text-[10px] font-medium text-neutral-400">Tender with saved source text</span><select value={selectedTenderId} onChange={event => { setSelectedTenderId(event.target.value); setReport(null); setEligibility(null); setError(""); }} className="h-10 w-full rounded-lg border border-white/[.08] bg-[#101010] px-3 text-[11px] text-neutral-200 outline-none"><option value="">Select analyzed tender</option>{tenders.map(tender => <option key={tender.id} value={tender.id}>{tender.title}{tender.reference ? ` · ${tender.reference}` : ""}</option>)}</select></label><button type="button" onClick={runAnalysis} disabled={!canRun} className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-white text-black hover:bg-neutral-200 disabled:bg-neutral-500 disabled:text-neutral-300 px-4 text-[11px] font-semibold transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45">{loading ? <LoaderCircle size={14} className="animate-spin"/> : <BrainCircuit size={14}/>} {loading ? "Reviewing tender pages…" : report ? "Analyze again" : "Analyze risk profile"}</button></div>
      {selectedTender && <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-neutral-500"><span>{selectedTender.name}</span><span>{allSourcePages} stored PDF pages</span><span>Analyzed {new Date(selectedTender.analyzedAt).toLocaleDateString()}</span></p>}
      {!tenders.length && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300/15 bg-amber-300/[.04] p-3"><p className="text-[10px] text-amber-100">Analyze a tender in Tender Analyzer to create a source-backed risk profile.</p><Link href="/analyzer" className="inline-flex items-center gap-1 text-[10px] font-semibold text-neutral-200">Open Analyzer<ArrowUpRight size={12}/></Link></div>}
      {selectedTender && !selectedTender.extractionComplete && <div role="status" className="mt-4 flex items-start gap-2 rounded-lg border border-amber-300/15 bg-amber-300/[.04] p-3 text-[10px] leading-5 text-amber-100"><AlertTriangle size={14} className="mt-0.5 shrink-0"/>This saved analysis does not include a complete page-text archive. Re-upload and re-analyze this tender to create a source-complete risk assessment.</div>}
    </section>

    {error && <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-400/20 bg-rose-400/[.06] p-3 text-[10px] leading-5 text-rose-200"><AlertTriangle size={14} className="mt-0.5 shrink-0"/>{error}</div>}
    {saveWarning && <div role="status" className="rounded-lg border border-amber-300/15 bg-amber-300/[.04] p-3 text-[10px] text-amber-100">{saveWarning}</div>}
    {loading && <section className="panel p-7"><div className="mx-auto max-w-lg text-center"><div className="relative mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-neutral-300/15 bg-neutral-400/[.07]"><LoaderCircle size={20} className="animate-spin text-neutral-200"/><span className="absolute inset-0 animate-ping rounded-2xl border border-neutral-300/10"/></div><p className="mt-4 text-[11px] font-semibold text-neutral-200">Reviewing all {allSourcePages} source pages</p><p className="mt-1 text-[10px] leading-5 text-neutral-500">The document is divided into source-preserving sections. Each returned quotation is checked against its cited page.</p><div className="mx-auto mt-4 h-1 w-56 overflow-hidden rounded-full bg-white/[.06]"><div className="h-full w-2/3 animate-pulse rounded-full bg-gradient-to-r from-neutral-400 to-neutral-400"/></div></div></section>}

    {report && <>
      {report.coverage.warning && <div role="status" className="flex items-start gap-2 rounded-lg border border-amber-300/15 bg-amber-300/[.04] p-3 text-[10px] leading-5 text-amber-100"><AlertTriangle size={14} className="mt-0.5 shrink-0"/>{report.coverage.warning}</div>}
      <section className="grid gap-3 lg:grid-cols-[1.15fr_.85fr]">
        <div className="panel flex flex-col justify-between gap-5 p-5 sm:flex-row sm:items-center sm:p-6"><div className="flex items-center gap-4"><span className="grid h-14 w-14 place-items-center rounded-2xl border border-neutral-300/15 bg-neutral-400/[.08] text-neutral-200"><Gauge size={23}/></span><div><p className="text-[10px] font-bold uppercase tracking-widest text-neutral-200">Overall tender risk</p><p className="mt-1 text-3xl font-semibold text-neutral-100">{report.scores.overall}<span className="ml-1 text-sm font-medium text-neutral-500">/100</span></p><p className="mt-1 max-w-xl text-[10px] leading-5 text-neutral-500">Higher scores indicate greater identified risk exposure. {report.coverage.analyzedPages} of {report.coverage.totalPages} pages analyzed.</p></div></div><div className="max-w-xs rounded-xl border border-white/[.06] bg-white/[.015] p-3 text-[10px] leading-4 text-neutral-500"><b className="text-neutral-300">Scoring formula</b><br/>Category score = average (severity Ã— likelihood) Ã· 12 Ã— 100. Overall = weighted category scores: Financial 25%, Legal 25%, Operational 20%, Technical 15%, Compliance 15%.</div></div>
        <div className="panel p-5 sm:p-6"><div className="mb-3 flex items-center justify-between"><div><h2 className="text-[11px] font-semibold text-neutral-200">Severity distribution</h2><p className="mt-1 text-[10px] text-neutral-500">{report.findings.length} source-supported findings</p></div><TrendingUp size={15} className="text-neutral-300"/></div><div className="grid grid-cols-4 gap-2">{([ ["CRITICAL", report.severityDistribution.critical], ["HIGH", report.severityDistribution.high], ["MEDIUM", report.severityDistribution.medium], ["LOW", report.severityDistribution.low] ] as const).map(([severity, count]) => <div key={severity} className={`rounded-lg border p-2.5 text-center ${severityStyle[severity]}`}><b className="block text-lg">{count}</b><span className="text-[9px] font-bold">{severity}</span></div>)}</div></div>
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.1fr_.9fr]"><div className="panel p-5 sm:p-6"><div className="mb-4 flex items-center justify-between"><div><h2 className="text-[12px] font-semibold text-neutral-200">Category exposure</h2><p className="mt-1 text-[10px] text-neutral-500">Weighted contribution to the risk profile</p></div><Scale size={15} className="text-neutral-500"/></div><div className="grid gap-2 sm:grid-cols-2">{categoryFields.map(({ category, score }) => <ScoreMeter key={category} title={categoryTitle[category]} score={report.scores[score]}/>)}</div></div>
        <div className="panel p-5 sm:p-6"><div className="mb-4"><h2 className="text-[12px] font-semibold text-neutral-200">Likelihood Ã— severity matrix</h2><p className="mt-1 text-[10px] text-neutral-500">Cell counts show findings at each intersection.</p></div><div className="grid grid-cols-[62px_repeat(3,minmax(0,1fr))] gap-1.5"><span/><div className="pb-1 text-center text-[10px] text-neutral-500">Low</div><div className="pb-1 text-center text-[10px] text-neutral-500">Medium</div><div className="pb-1 text-center text-[10px] text-neutral-500">High</div>{severityOrderAscending.map(severity => <div key={severity} className="contents"><span className="flex items-center text-[10px] text-neutral-500">{severity}</span>{likelihoodOrder.toReversed().map(likelihood => { const count = report.findings.filter(item => item.severity === severity && item.likelihood === likelihood).length; return <div key={likelihood} title={`${severity} severity, ${likelihood.toLowerCase()} likelihood`} className={`grid h-9 place-items-center rounded-md border text-[10px] font-semibold ${count ? severityStyle[severity] : "border-white/[.04] bg-white/[.015] text-neutral-700"}`}>{count || "·"}</div>; })}</div>)}</div><p className="mt-2 text-right text-[9px] uppercase tracking-wider text-neutral-600">Likelihood â†’</p></div></section>

      {disqualificationConditions.length > 0 && <section className="panel border-rose-300/15 p-5"><div className="mb-3 flex items-center gap-2"><ShieldAlert size={15} className="text-rose-300"/><h2 className="text-[11px] font-semibold text-rose-100">Mandatory disqualification warnings</h2></div><div className="grid gap-2 md:grid-cols-2">{disqualificationConditions.map((condition, index) => <div key={`${condition.value}-${index}`} className="rounded-lg border border-rose-300/[.08] bg-rose-300/[.025] p-3"><p className="text-[10px] font-medium text-neutral-200">{condition.value}</p><blockquote className="mt-1.5 border-l border-rose-300/30 pl-2 text-[10px] italic leading-4 text-neutral-400">“{condition.supportingQuote}”</blockquote><p className="mt-1 text-[10px] text-rose-200/70">Tender page {condition.sourcePageNumbers.join(", ") || "reference unavailable"}</p></div>)}</div></section>}

      {criticalFindings.length > 0 && <section className="panel border-red-300/15 p-5"><div className="mb-3 flex items-center gap-2"><AlertTriangle size={15} className="text-red-200"/><h2 className="text-[11px] font-semibold text-red-100">Critical findings · priority review</h2></div><div className="grid gap-2 md:grid-cols-2">{criticalFindings.map(finding => <div key={finding.riskId} className="rounded-lg border border-red-300/[.09] bg-red-300/[.025] p-3"><div className="flex items-center justify-between gap-2"><b className="text-[10px] font-medium text-neutral-100">{finding.title}</b><span className="text-[9px] font-bold text-red-200">{finding.priority}</span></div><p className="mt-1 text-[10px] leading-4 text-neutral-400">{finding.description}</p><p className="mt-2 text-[10px] text-red-200/80">{finding.sourceReferences.map(source => `Page ${source.pageNumber}`).join(", ")}</p></div>)}</div></section>}

        <section className="grid gap-5 xl:grid-cols-[1.2fr_.8fr]"><div className="panel overflow-hidden"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.06] p-5"><div><h2 className="text-[12px] font-semibold text-neutral-200">Risk findings</h2><p className="mt-1 text-[10px] text-neutral-500">Open a finding for evidence, impact, and mitigation.</p></div><select aria-label="Filter risks by severity" value={filter} onChange={event => setFilter(event.target.value as SeverityFilter)} className="h-8 rounded-lg border border-white/[.08] bg-[#101010] px-2.5 text-[10px] text-neutral-300"><option value="ALL">All risks</option><option value="CRITICAL">Critical</option><option value="HIGH">High</option><option value="MEDIUM">Medium</option><option value="LOW">Low</option></select></div><div className="max-h-[850px] space-y-2 overflow-y-auto p-4">{filteredRisks.length ? filteredRisks.map(finding => <details key={finding.riskId} className="group rounded-xl border border-white/[.06] bg-white/[.015]"><summary className="flex cursor-pointer list-none flex-wrap items-start gap-3 p-3"><span className={`rounded-full border px-2 py-1 text-[9px] font-bold ${severityStyle[finding.severity]}`}>{finding.severity}</span><span className="min-w-0 flex-1"><b className="block text-[11px] font-medium text-neutral-200">{finding.title}</b><small className="mt-1 block text-[10px] text-neutral-500">{finding.riskId} · {categoryTitle[finding.category]} · {finding.likelihood} likelihood · {finding.priority} priority</small></span><span className="text-[10px] text-neutral-200">{finding.riskScore}/12</span></summary><div className="space-y-3 border-t border-white/[.05] p-3"><p className="text-[10px] leading-5 text-neutral-300">{finding.description}</p><div className="grid gap-2 md:grid-cols-2"><div className="rounded-lg border border-white/[.05] bg-black/10 p-3"><p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-rose-200">Potential business impact · AI assessment</p><p className="text-[10px] leading-4 text-neutral-400">{finding.potentialBusinessImpact}</p></div><div className="rounded-lg border border-white/[.05] bg-black/10 p-3"><p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-200">Recommended mitigation · AI suggestion</p><p className="text-[10px] leading-4 text-neutral-400">{finding.recommendedMitigation}</p></div></div><div className="rounded-lg border border-neutral-300/[.09] bg-neutral-300/[.025] p-3"><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><p className="text-[10px] font-semibold uppercase tracking-wider text-neutral-200">Source evidence · {finding.basis === "FACT" ? "Tender fact" : "AI interpretation"}</p><span className="text-[9px] text-neutral-500">{finding.confidence} confidence{finding.requiresReview ? " · review suggested" : ""}</span></div>{finding.sourceReferences.map((source, index) => <div key={`${source.pageNumber}-${index}`} className="mb-2 last:mb-0"><blockquote className="border-l-2 border-neutral-300/40 pl-2.5 text-[10px] italic leading-5 text-neutral-300">“{source.supportingQuotation}”</blockquote><p className="mt-1 text-[10px] text-neutral-200/80">Page {source.pageNumber}{source.relevantClause ? ` · ${source.relevantClause}` : ""}</p></div>)}</div></div></details>) : <div className="px-4 py-10 text-center"><p className="text-[11px] font-medium text-neutral-300">{report.findings.length ? "No findings match this severity filter." : "No major risks were identified in the analyzed text."}</p><p className="mt-1 text-[10px] leading-4 text-neutral-600">This is not a guarantee that the tender is risk-free. Confirm the full PDF and obtain professional advice where needed.</p></div>}</div></div>
        <div className="space-y-5"><section className="panel p-5"><div className="mb-3 flex items-center gap-2"><BadgeCheck size={14} className="text-neutral-300"/><h2 className="text-[11px] font-semibold text-neutral-200">Eligibility — separate assessment</h2></div>{eligibility ? <><p className={`text-[11px] font-semibold ${eligibility.overall === "ELIGIBLE" ? "text-emerald-300" : eligibility.overall === "NOT_ELIGIBLE" ? "text-rose-300" : "text-amber-200"}`}>{eligibility.overall.replaceAll("_", " ")}</p><div className="mt-3 flex items-center justify-between border-t border-white/[.05] pt-3 text-[10px]"><span className="text-neutral-500">Suitability score</span><b className="text-neutral-200">{eligibility.suitability.assessedRequirements ? `${eligibility.suitability.score}/100` : "—"}</b></div></> : profile ? <p className="text-[10px] leading-5 text-neutral-500">Eligibility comparison is not available yet. The risk assessment is independent and does not replace eligibility.</p> : <p className="text-[10px] leading-5 text-neutral-500">Add a company profile to show separate eligibility and suitability metrics.</p>}</section>
          <section className="panel p-5"><div className="mb-3 flex items-center gap-2"><AlertTriangle size={14} className="text-amber-200"/><h2 className="text-[11px] font-semibold text-neutral-200">Review notes</h2></div><p className="text-[10px] leading-5 text-neutral-400">{report.summary}</p><p className="mt-2 text-[10px] leading-4 text-neutral-600">AI interpretations are separated from direct tender facts. Risk findings are not definitive legal advice.</p>{report.findings.some(item => item.requiresReview) && <p className="mt-2 rounded-md border border-amber-300/10 bg-amber-300/[.03] p-2 text-[10px] text-amber-100">Some findings are uncertain or inferred. Review their source wording before relying on the severity or likelihood rating.</p>}</section></div>
      </section>

      <section className="panel p-5 sm:p-6"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-[12px] font-semibold text-neutral-200">Tender risk comparison</h2><p className="mt-1 text-[10px] text-neutral-500">Compare saved risk profiles with matching analysis coverage.</p></div><select aria-label="Tender to compare" value={compareRiskId} onChange={event => setCompareRiskId(event.target.value)} className="h-9 min-w-56 rounded-lg border border-white/[.08] bg-[#101010] px-2.5 text-[10px] text-neutral-300"><option value="">Select another analyzed tender</option>{savedRisks.filter(saved => saved.report.tender.id !== report.tender.id).map(saved => <option key={saved.id} value={saved.id}>{saved.report.tender.title} · {saved.report.tender.reference ?? saved.report.generatedAt.slice(0, 10)}</option>)}</select></div>
        {comparedRisk ? <><div className="grid gap-2 sm:grid-cols-2"><div className="rounded-xl border border-neutral-300/10 bg-neutral-300/[.025] p-4"><span className="text-[10px] text-neutral-500">Current</span><h3 className="mt-1 text-[11px] font-semibold text-neutral-200">{report.tender.title}</h3><p className="mt-2 text-xl font-semibold text-neutral-200">{report.scores.overall}<span className="text-xs text-neutral-500">/100 risk</span></p><p className="mt-1 text-[10px] text-neutral-500">{report.coverage.analyzedPages}/{report.coverage.totalPages} pages</p></div><div className="rounded-xl border border-neutral-300/10 bg-neutral-300/[.025] p-4"><span className="text-[10px] text-neutral-500">Compared</span><h3 className="mt-1 text-[11px] font-semibold text-neutral-200">{comparedRisk.tender.title}</h3><p className="mt-2 text-xl font-semibold text-neutral-200">{comparedRisk.scores.overall}<span className="text-xs text-neutral-500">/100 risk</span></p><p className="mt-1 text-[10px] text-neutral-500">{comparedRisk.coverage.analyzedPages}/{comparedRisk.coverage.totalPages} pages</p></div></div>{(report.coverage.complete !== comparedRisk.coverage.complete || report.coverage.totalPages !== comparedRisk.coverage.totalPages) && <p className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300/15 bg-amber-300/[.04] p-3 text-[10px] leading-4 text-amber-100"><AlertTriangle size={12} className="mt-0.5 shrink-0"/>These risk profiles have different source coverage. Compare cautiously; missing source pages may hide additional risks.</p>}<div className="mt-4 overflow-x-auto"><table className="w-full min-w-[540px] text-left"><thead><tr className="border-b border-white/[.06] text-[10px] uppercase tracking-wider text-neutral-600"><th className="py-2">Risk dimension</th><th className="px-3 py-2">{report.tender.title}</th><th className="px-3 py-2">{comparedRisk.tender.title}</th></tr></thead><tbody>{[["Financial exposure", report.scores.financial, comparedRisk.scores.financial], ["Legal risk", report.scores.legal, comparedRisk.scores.legal], ["Operational risk", report.scores.operational, comparedRisk.scores.operational], ["Technical risk", report.scores.technical, comparedRisk.scores.technical], ["Compliance requirements", report.scores.compliance, comparedRisk.scores.compliance], ["Critical findings", report.severityDistribution.critical, comparedRisk.severityDistribution.critical]].map(([title, current, other]) => <tr key={String(title)} className="border-b border-white/[.04] text-[10px]"><td className="py-2.5 text-neutral-400">{title}</td><td className="px-3 py-2.5 text-neutral-200">{current}</td><td className="px-3 py-2.5 text-neutral-200">{other}</td></tr>)}</tbody></table></div></> : <div className="flex min-h-20 items-center justify-center text-[10px] text-neutral-500">{savedRisks.length > 1 ? "Select a different analyzed tender to compare risk profiles." : "Analyze a second tender to enable risk comparison."}</div>}
      </section>

      <p className="px-1 text-[10px] leading-4 text-neutral-600">Risk scores are decision support, not eligibility scores or legal advice. Results depend on selectable text and may omit information in scans, tables, or poorly extracted pages.</p>
    </>}

    {!report && !loading && selectedTender && selectedTender.extractionComplete && <section className="panel flex min-h-44 flex-col items-center justify-center px-5 py-8 text-center"><span className="grid h-10 w-10 place-items-center rounded-xl bg-neutral-400/[.08] text-neutral-200"><ShieldAlert size={18}/></span><h2 className="mt-3 text-[11px] font-semibold text-neutral-200">Source-backed risk intelligence</h2><p className="mt-1 max-w-xl text-[10px] leading-5 text-neutral-500">Run the analysis to inspect financial, contractual, operational, technical, and compliance exposure across the saved PDF pages.</p></section>}
  </div>;
}
