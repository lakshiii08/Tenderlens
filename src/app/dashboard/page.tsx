"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowDownUp, ArrowUpRight, BadgeCheck, CalendarClock, Clock3, FileBarChart, FileSearch2, Files, Plus, Search, ShieldAlert } from "lucide-react";
import { ButtonLink, PageTitle, SectionHeading, StatusPill } from "@/components/ui";
import { listTenderAnalyses } from "@/lib/tender-storage";
import { loadCompanyProfile } from "@/lib/company-storage";
import { listRiskAnalyses } from "@/lib/risk-storage";
import { listEligibilityAssessments } from "@/lib/eligibility-storage";
import { listProposals } from "@/lib/proposal-storage";
import type { SavedTenderAnalysis } from "@/types/saved-tender";
import type { CompanyProfile } from "@/types/company";
import type { RiskAnalysisResult } from "@/types/risk-analysis";
import type { ProposalDraft } from "@/types/proposal";

type RiskSaved = Awaited<ReturnType<typeof listRiskAnalyses>>[number];
type EligibilitySaved = Awaited<ReturnType<typeof listEligibilityAssessments>>[number];
type SortMode = "recent" | "title" | "deadline";

const evidenceForProfile = (profile: CompanyProfile | null) => profile ? [
  Boolean(profile.basic.legalName.trim()),
  Boolean(profile.basic.registrationNumber.trim() || profile.basic.gstin.trim() || profile.basic.pan.trim()),
  Boolean(profile.financial.turnover.some(item => item.amount.trim()) || profile.financial.netWorth.trim()),
  Boolean(profile.experience.yearsOfOperation.trim() || profile.experience.completedProjects.trim() || profile.experience.governmentExperience.trim()),
  Boolean(profile.certifications.iso.trim() || profile.certifications.msme.trim() || profile.certifications.industrySpecific.trim()),
  Boolean(profile.capabilities.expertise.trim() || profile.capabilities.equipment.trim() || profile.capabilities.technicalStaff.trim()),
  profile.documents.length > 0,
] : Array(7).fill(false);

function dateValue(value: string | null | undefined): Date | null {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time) : null;
}

function formattedDate(value: string | null | undefined) {
  const date = dateValue(value);
  return date ? new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" }).format(date) : "Not specified";
}

function riskLabel(result: RiskAnalysisResult | undefined) {
  if (!result) return "Not assessed";
  if (result.scores.overall >= 70 || result.severityDistribution.critical > 0) return "High risk";
  if (result.scores.overall >= 40 || result.severityDistribution.high > 0) return "Review";
  return "Low risk";
}

export default function DashboardPage() {
  const [tenders, setTenders] = useState<SavedTenderAnalysis[]>([]);
  const [risks, setRisks] = useState<RiskSaved[]>([]);
  const [eligibility, setEligibility] = useState<EligibilitySaved[]>([]);
  const [proposals, setProposals] = useState<ProposalDraft[]>([]);
  const [company, setCompany] = useState<CompanyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortMode>("recent");
  const [currentTime, setCurrentTime] = useState(0);

  useEffect(() => {
    Promise.all([listTenderAnalyses(), listRiskAnalyses(), listEligibilityAssessments(), listProposals(), loadCompanyProfile()])
      .then(([savedTenders, savedRisks, savedEligibility, savedProposals, savedCompany]) => {
        setTenders(savedTenders); setRisks(savedRisks); setEligibility(savedEligibility); setProposals(savedProposals); setCompany(savedCompany);
        setCurrentTime(Date.now());
      })
      .catch(() => setError("Workspace records could not be loaded. Check your connection and account, then retry."))
      .finally(() => setLoading(false));
  }, []);

  const latestRiskByTender = useMemo(() => {
    const byTender = new Map<string, RiskAnalysisResult>();
    for (const saved of [...risks].sort((a, b) => b.report.generatedAt.localeCompare(a.report.generatedAt))) if (!byTender.has(saved.tenderId)) byTender.set(saved.tenderId, saved.report);
    return byTender;
  }, [risks]);
  const latestEligibilityByTender = useMemo(() => {
    const byTender = new Map<string, EligibilitySaved>();
    for (const saved of eligibility) if (!byTender.has(saved.tenderId)) byTender.set(saved.tenderId, saved);
    return byTender;
  }, [eligibility]);

  const filteredTenders = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const rows = tenders.filter(tender => !normalized || [tender.title, tender.reference, tender.analysis.generalInformation.issuingOrganization.value].some(value => value?.toLowerCase().includes(normalized)));
    if (sort === "title") return rows.sort((a, b) => a.title.localeCompare(b.title));
    if (sort === "deadline") return rows.sort((a, b) => {
      const ad = dateValue(a.analysis.generalInformation.submissionDeadline.value)?.getTime() ?? Number.MAX_SAFE_INTEGER;
      const bd = dateValue(b.analysis.generalInformation.submissionDeadline.value)?.getTime() ?? Number.MAX_SAFE_INTEGER;
      return ad - bd;
    });
    return rows.sort((a, b) => b.analyzedAt.localeCompare(a.analyzedAt));
  }, [tenders, query, sort]);

  const eligibleCount = new Set(eligibility.filter(item => item.report.overall === "ELIGIBLE").map(item => item.tenderId)).size;
  const highRiskCount = new Set([...latestRiskByTender.entries()].filter(([, report]) => report.scores.overall >= 70 || report.severityDistribution.critical > 0).map(([id]) => id)).size;
  const activeProposalCount = proposals.filter(item => item.status === "DRAFT" || item.status === "IN_REVIEW").length;
  const latestAnalysis = tenders.reduce<string | null>((latest, tender) => !latest || tender.analyzedAt > latest ? tender.analyzedAt : latest, null);
  const profileEvidence = evidenceForProfile(company);
  const profilePercent = Math.round(profileEvidence.filter(Boolean).length / profileEvidence.length * 100);
  const missingChecks = eligibility.reduce((total, saved) => total + saved.report.findings.filter(item => item.status === "MISSING" || item.status === "NEEDS_REVIEW").length, 0);
  const upcomingDeadlines = tenders.map(tender => ({ tender, date: dateValue(tender.analysis.generalInformation.submissionDeadline.value) })).filter(item => item.date && item.date.getTime() >= currentTime).sort((a, b) => a.date!.getTime() - b.date!.getTime()).slice(0, 3);
  const topRisks = [...latestRiskByTender.entries()].flatMap(([tenderId, report]) => report.findings.filter(item => item.severity === "CRITICAL" || item.severity === "HIGH").map(item => ({ tenderId, title: item.title, severity: item.severity, tenderTitle: report.tender.title, page: item.sourcePageNumber }))).slice(0, 4);

  const metrics = [
    { label: "Tenders analyzed", value: tenders.length, note: "Saved source documents", icon: FileSearch2, tone: "plain" },
    { label: "Eligible tenders", value: eligibleCount, note: `${eligibility.length} saved assessments`, icon: BadgeCheck, tone: "success" },
    { label: "High-risk tenders", value: highRiskCount, note: "High score or critical finding", icon: ShieldAlert, tone: "risk" },
    { label: "Active proposals", value: activeProposalCount, note: `${proposals.filter(item => item.status === "APPROVED").length} approved`, icon: Files, tone: "plain" },
  ];

  return <div className="space-y-5">
    <PageTitle eyebrow="Workspace overview" title="Tender dashboard" description="A current view of your tender pipeline, qualification status, and bid work." action={<ButtonLink href="/analyzer"><Plus size={15}/>Analyze new tender</ButtonLink>}/>

    {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-400/20 bg-red-400/[.05] px-4 py-3 text-[11px] text-red-200"><span>{error}</span><button type="button" onClick={() => window.location.reload()} className="rounded border border-red-300/20 px-3 py-1.5 text-[11px] hover:bg-red-400/10">Retry</button></div>}

    <section aria-label="Workspace metrics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {metrics.map((metric, index) => { const Icon = metric.icon; return <article key={metric.label} className={`panel relative overflow-hidden p-4 ${index === 0 ? "border-t-2 border-t-white" : ""}`}>
        <div className="flex items-start justify-between gap-3"><div><p className="text-[11px] font-medium text-neutral-400">{metric.label}</p><p className="mt-3 text-[28px] font-semibold leading-none tracking-[-.04em] text-white">{loading ? "—" : metric.value}</p></div><span className={`grid h-8 w-8 place-items-center rounded-md border ${metric.tone === "success" ? "border-emerald-500/20 bg-emerald-500/[.06] text-emerald-200" : metric.tone === "risk" ? "border-red-500/20 bg-red-500/[.06] text-red-200" : "border-neutral-700 bg-neutral-900 text-neutral-300"}`}><Icon size={15}/></span></div>
        <p className="mt-3 text-[11px] text-neutral-500">{metric.note}</p>
      </article>; })}
    </section>

    <div className="grid gap-4 2xl:grid-cols-[minmax(0,1.65fr)_minmax(290px,.75fr)]">
      <section className="panel min-w-0 overflow-hidden">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-neutral-800 px-4 py-4 sm:px-5">
          <div><SectionHeading title="Tender pipeline" detail={`${tenders.length} saved tender${tenders.length === 1 ? "" : "s"}${latestAnalysis ? ` · Last analyzed ${formattedDate(latestAnalysis)}` : ""}`}/></div>
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <label className="relative min-w-0 flex-1 sm:w-52"><span className="sr-only">Search tenders</span><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-500"/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search title or organization" className="h-9 w-full rounded-md border border-neutral-700 bg-neutral-950 pl-8 pr-3 text-[11px] text-neutral-200 outline-none placeholder:text-neutral-600 focus:border-neutral-400"/></label>
            <label className="relative"><span className="sr-only">Sort tenders</span><ArrowDownUp size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-neutral-500"/><select value={sort} onChange={event => setSort(event.target.value as SortMode)} className="h-9 rounded-md border border-neutral-700 bg-neutral-950 pl-8 pr-7 text-[11px] text-neutral-300 outline-none focus:border-neutral-400"><option value="recent">Recently analyzed</option><option value="title">Tender title</option><option value="deadline">Deadline</option></select></label>
          </div>
        </div>
        {loading ? <div className="p-8 text-center text-[11px] text-neutral-500">Loading saved tenders…</div> : filteredTenders.length ? <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-left">
            <thead><tr className="border-b border-neutral-800 bg-neutral-950/60 text-[10px] font-medium text-neutral-500"><th className="px-4 py-3 font-medium sm:px-5">Tender / reference</th><th className="px-3 py-3 font-medium">Organization</th><th className="px-3 py-3 font-medium">Deadline</th><th className="px-3 py-3 font-medium">Eligibility</th><th className="px-3 py-3 font-medium">Risk</th><th className="px-3 py-3 font-medium">Analyzed</th><th className="px-4 py-3 text-right font-medium">Quick links</th></tr></thead>
            <tbody>{filteredTenders.map(tender => {
              const eligible = latestEligibilityByTender.get(tender.id);
              const risk = latestRiskByTender.get(tender.id);
              const organization = tender.analysis.generalInformation.issuingOrganization.value || "Not stated in source";
              const deadline = tender.analysis.generalInformation.submissionDeadline.value;
              return <tr key={tender.id} className="border-b border-neutral-800/70 transition-colors last:border-0 hover:bg-neutral-900/65">
                <td className="max-w-[260px] px-4 py-3.5 sm:px-5"><p className="truncate text-[11px] font-medium text-neutral-100" title={tender.title}>{tender.title}</p><p className="mt-1 truncate text-[10px] text-neutral-500">{tender.reference || tender.name}</p></td>
                <td className="max-w-[180px] truncate px-3 py-3.5 text-[11px] text-neutral-400" title={organization}>{organization}</td>
                <td className="max-w-[180px] px-3 py-3.5 text-[11px] text-neutral-400"><span className="block truncate" title={deadline || "Not specified"}>{deadline || "Not specified"}</span></td>
                <td className="px-3 py-3.5">{eligible ? <StatusPill status={eligible.status}/> : <span className="text-[11px] text-neutral-600">Not assessed</span>}</td>
                <td className="px-3 py-3.5"><div className="flex items-center gap-1.5">{risk && <span className="text-[10px] tabular-nums text-neutral-500">{risk.scores.overall}</span>}<StatusPill status={riskLabel(risk)}/></div></td>
                <td className="whitespace-nowrap px-3 py-3.5 text-[11px] text-neutral-500">{formattedDate(tender.analyzedAt)}</td>
                <td className="px-4 py-3.5 text-right"><div className="flex justify-end gap-2"><Link href="/eligibility" className="rounded border border-neutral-700 px-2 py-1.5 text-[10px] text-neutral-300 hover:border-neutral-500 hover:text-white">Eligibility</Link><Link href="/risk" className="rounded border border-neutral-700 px-2 py-1.5 text-[10px] text-neutral-300 hover:border-neutral-500 hover:text-white">Risk</Link></div></td>
              </tr>;
            })}</tbody>
          </table>
        </div> : <div className="flex min-h-52 flex-col items-center justify-center px-5 py-8 text-center"><span className="grid h-10 w-10 place-items-center rounded-lg border border-neutral-800 bg-neutral-950 text-neutral-400"><FileBarChart size={17}/></span><h3 className="mt-3 text-[12px] font-medium text-neutral-200">{query ? "No tenders match your search" : "Your tender pipeline is clear"}</h3><p className="mt-1 max-w-sm text-[11px] leading-5 text-neutral-500">{query ? "Try a different title, reference, or organization." : "Upload and analyze a tender to start tracking deadlines, eligibility, and risk in one place."}</p>{!query && <Link href="/analyzer" className="primary-action mt-3 inline-flex items-center gap-1.5 rounded-md bg-white px-3 py-2 text-[11px] font-semibold text-black hover:bg-neutral-200"><Plus size={13}/>Analyze a tender</Link>}</div>}
      </section>

      <aside className="space-y-4">
        <section className="panel p-4 sm:p-5">
          <SectionHeading title="Company readiness" detail={company?.basic.legalName || "Workspace profile"} href="/company"/>
          <div className="mt-4 flex items-end justify-between"><span className="text-[28px] font-semibold tracking-[-.04em]">{loading ? "—" : `${profilePercent}%`}</span><span className="mb-1 text-[11px] text-neutral-500">profile evidence completed</span></div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-neutral-800"><div className="h-full bg-white transition-[width]" style={{ width: `${profilePercent}%` }}/></div>
          <p className="mt-3 text-[11px] leading-4 text-neutral-500">{company ? `${profileEvidence.filter(Boolean).length} of ${profileEvidence.length} profile areas have evidence.` : "Add company qualifications and source documents for eligibility checks."}</p>
          <Link href="/company" className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-neutral-200 hover:text-white">{company ? "Review company profile" : "Complete company profile"}<ArrowUpRight size={12}/></Link>
          {missingChecks > 0 && <p className="mt-3 border-t border-neutral-800 pt-3 text-[11px] text-amber-200">{missingChecks} eligibility item{missingChecks === 1 ? "" : "s"} need evidence or review.</p>}
        </section>

        <section className="panel p-4 sm:p-5">
          <SectionHeading title="Submission deadlines" detail="Dates extracted from saved source tenders"/>
          {upcomingDeadlines.length ? <div className="divide-y divide-neutral-800">{upcomingDeadlines.map(({ tender, date }) => <div key={tender.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0"><CalendarClock size={15} className="mt-0.5 shrink-0 text-neutral-400"/><div className="min-w-0 flex-1"><p className="truncate text-[11px] font-medium text-neutral-200">{tender.title}</p><p className="mt-1 text-[10px] text-neutral-500">{formattedDate(date?.toISOString())}</p></div></div>)}</div> : <p className="rounded-md border border-neutral-800 bg-neutral-950/60 p-3 text-[11px] leading-4 text-neutral-500">No upcoming date-based submission deadlines are available in saved tender records.</p>}
        </section>

        <section className="panel p-4 sm:p-5">
          <SectionHeading title="Priority risk alerts" detail="High and critical source findings" href="/risk"/>
          {topRisks.length ? <div className="space-y-2">{topRisks.map((risk, index) => <div key={`${risk.tenderId}-${risk.page}-${risk.title}-${index}`} className="flex gap-2.5 rounded-md border border-neutral-800 bg-neutral-950/50 p-2.5"><ShieldAlert size={14} className={risk.severity === "CRITICAL" ? "mt-0.5 shrink-0 text-red-300" : "mt-0.5 shrink-0 text-amber-200"}/><div className="min-w-0"><p className="truncate text-[11px] font-medium text-neutral-200">{risk.title}</p><p className="mt-1 truncate text-[10px] text-neutral-500">{risk.tenderTitle} · page {risk.page}</p></div></div>)}</div> : <p className="rounded-md border border-neutral-800 bg-neutral-950/60 p-3 text-[11px] leading-4 text-neutral-500">No saved high-priority risk findings.</p>}
        </section>
      </aside>
    </div>

    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-800 pt-3 text-[11px] text-neutral-500"><span className="flex items-center gap-1.5"><Clock3 size={12}/>{latestAnalysis ? `Workspace activity through ${formattedDate(latestAnalysis)}` : "No tender analysis activity yet"}</span><Link href="/reports" className="inline-flex items-center gap-1 text-neutral-300 hover:text-white">Open document workspace<ArrowUpRight size={12}/></Link></div>
  </div>;
}
