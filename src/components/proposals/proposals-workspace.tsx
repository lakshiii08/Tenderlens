"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, ArrowDownToLine, ArrowUpRight, BadgeCheck, Bold, FilePlus2, FileText, History, Italic, LoaderCircle, List, Plus, RefreshCw, Save, ShieldAlert, Sparkles, Trash2 } from "lucide-react";
import { loadCompanyProfile } from "@/lib/company-storage";
import { listTenderAnalyses } from "@/lib/tender-storage";
import { listRiskAnalyses } from "@/lib/risk-storage";
import { getProposal, listProposals, saveProposal } from "@/lib/proposal-storage";
import { proposalSections, proposalTypeLabels, allProposalTypes } from "@/lib/proposal-catalog";
import { appendProposalVersion, proposalSnapshot, restoreProposalVersion } from "@/lib/proposal-draft";
import type { SavedTenderAnalysis } from "@/types/saved-tender";
import type { CompanyProfile } from "@/types/company";
import type { EligibilityResult } from "@/lib/eligibility-engine";
import type { RiskAnalysisResult } from "@/types/risk-analysis";
import type { ComplianceMatrixItem, ProposalBlock, ProposalDraft, ProposalPricingItem, ProposalSection, ProposalType } from "@/types/proposal";
import { PricingTable } from "@/components/proposals/pricing-table";
import { ProposalMarkdown } from "@/components/proposals/proposal-markdown";

type WorkspaceTab = "EDITOR" | "PREVIEW" | "PRICING" | "COMPLIANCE" | "HISTORY";
const tabs: Array<{ id: WorkspaceTab; label: string }> = [
  { id: "EDITOR", label: "Editor" }, { id: "PREVIEW", label: "Preview" }, { id: "PRICING", label: "Pricing" }, { id: "COMPLIANCE", label: "Compliance" }, { id: "HISTORY", label: "Versions" },
];

function matrixFromEligibility(result: EligibilityResult | null): ComplianceMatrixItem[] {
  if (!result) return [];
  return result.findings.map(finding => ({
    requirement: finding.requirement,
    mandatory: finding.mandatory,
    companyResponse: finding.companyInformation,
    supportingEvidence: finding.companyEvidence,
    complianceStatus: finding.status,
    tenderPageNumbers: finding.tenderSource.pageNumbers,
    clauseReference: finding.tenderSource.clause,
    explanation: finding.explanation,
  }));
}

function statusStyle(status: string) {
  return status === "VERIFIED" || status === "APPROVED" ? "border-emerald-400/15 bg-emerald-400/[.08] text-emerald-300"
    : status === "NOT_MET" ? "border-rose-400/15 bg-rose-400/[.08] text-rose-300"
      : status === "MISSING" || status === "DRAFT" ? "border-white/[.09] bg-white/[.035] text-neutral-300"
        : "border-amber-400/15 bg-amber-400/[.08] text-amber-200";
}

function StatusPill({ value }: { value: string }) {
  return <span className={`inline-flex rounded-full border px-2 py-1 text-[9px] font-bold uppercase tracking-wide ${statusStyle(value)}`}>{value.replaceAll("_", " ")}</span>;
}

export function ProposalsWorkspace() {
  const [tenders, setTenders] = useState<SavedTenderAnalysis[]>([]);
  const [risks, setRisks] = useState<RiskAnalysisResult[]>([]);
  const [company, setCompany] = useState<CompanyProfile | null>(null);
  const [proposals, setProposals] = useState<ProposalDraft[]>([]);
  const [draft, setDraft] = useState<ProposalDraft | null>(null);
  const [selectedTenderId, setSelectedTenderId] = useState("");
  const [proposalType, setProposalType] = useState<ProposalType>("TECHNICAL");
  const [eligibility, setEligibility] = useState<EligibilityResult | null>(null);
  const [loadingInputs, setLoadingInputs] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [regenerating, setRegenerating] = useState("");
  const [tab, setTab] = useState<WorkspaceTab>("EDITOR");
  const [activeSectionId, setActiveSectionId] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [approvalPrompt, setApprovalPrompt] = useState(false);
  const [saveState, setSaveState] = useState("Saved locally");
  const dirty = useRef(false);
  const editorRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  useEffect(() => {
    Promise.all([listTenderAnalyses(), listRiskAnalyses(), loadCompanyProfile(), listProposals()]).then(([savedTenders, savedRisks, profile, savedProposals]) => {
      setTenders(savedTenders);
      setRisks(savedRisks.map(item => item.report));
      setCompany(profile);
      setProposals(savedProposals);
      if (savedTenders.length) setSelectedTenderId(savedTenders[0].id);
      if (savedProposals.length) {
        setDraft(savedProposals[0]);
        setSelectedTenderId(savedProposals[0].tenderId);
        setProposalType(savedProposals[0].proposalType);
        setEligibility(savedProposals[0].eligibilitySummary);
        setActiveSectionId(savedProposals[0].sections[0]?.id ?? "");
      }
    }).catch(() => setError("TenderLens could not load browser storage. Check local storage permissions and reload."))
      .finally(() => setLoadingInputs(false));
  }, []);

  const selectedTender = tenders.find(tender => tender.id === (draft?.tenderId ?? selectedTenderId)) ?? null;
  const risk = risks.find(item => item.tender.id === selectedTender?.id) ?? null;
  const activeSection = draft?.sections.find(section => section.id === activeSectionId) ?? draft?.sections[0] ?? null;
  const currentProposalList = useMemo(() => proposals.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [proposals]);

  useEffect(() => {
    if (!company || !selectedTender || draft) return;
    const controller = new AbortController();
    fetch("/api/eligibility", {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
      body: JSON.stringify({ tenderId: selectedTender.id, pageReferences: selectedTender.pageReferences, analysis: selectedTender.analysis, companyProfile: company }),
    }).then(async response => {
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload?.error?.message ?? "Eligibility check failed.");
      setEligibility(payload.report as EligibilityResult);
    }).catch(cause => { if (!controller.signal.aborted) setNotice(cause instanceof Error ? cause.message : "Eligibility assessment is unavailable."); });
    return () => controller.abort();
  }, [company, selectedTenderId, selectedTender, draft]);

  useEffect(() => {
    if (!draft || !dirty.current) return;
    const timer = setTimeout(() => {
      const next = { ...draft, updatedAt: new Date().toISOString() };
      saveProposal(next).then(() => {
        dirty.current = false;
        setDraft(next);
        setProposals(current => [next, ...current.filter(item => item.id !== next.id)]);
        setSaveState(`Autosaved ${new Date().toLocaleTimeString()}`);
      }).catch(() => setSaveState("Autosave failed · retry with Save draft"));
    }, 900);
    return () => clearTimeout(timer);
  }, [draft]);

  function changeDraft(update: (current: ProposalDraft) => ProposalDraft) {
    setDraft(current => current ? { ...update(current), status: current.status === "APPROVED" || current.status === "EXPORTED" ? "DRAFT" : current.status, approvedAt: current.status === "APPROVED" ? null : current.approvedAt } : current);
    dirty.current = true;
    setSaveState("Saving changes…");
  }

  async function resolveEligibility(): Promise<EligibilityResult | null> {
    if (!company || !selectedTender) return null;
    if (eligibility?.tender.id === selectedTender.id && eligibility.company.id === company.id) return eligibility;
    const response = await fetch("/api/eligibility", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tenderId: selectedTender.id, pageReferences: selectedTender.pageReferences, analysis: selectedTender.analysis, companyProfile: company }) });
    const payload = await response.json();
    if (!response.ok || !payload.ok) throw new Error(payload?.error?.message ?? "Eligibility check is unavailable.");
    setEligibility(payload.report as EligibilityResult);
    return payload.report as EligibilityResult;
  }

  async function generate(type = proposalType, sectionKey?: string) {
    if (!company || !selectedTender?.pages?.length || !selectedTender.extractionComplete) {
      setError("Select a saved tender with complete page text and a company profile. Re-analyze older tender records to archive their original pages.");
      return;
    }
    setError("");
    setNotice("");
    if (sectionKey) setRegenerating(sectionKey);
    else setGenerating(true);
    try {
      const assessment = await resolveEligibility();
      const matchingRisk = risks.find(item => item.tender.id === selectedTender.id) ?? null;
      const response = await fetch("/api/proposals/generate", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ proposalType: type, sectionKey, tenderId: selectedTender.id, analysis: selectedTender.analysis, pages: selectedTender.pages, companyProfile: company, eligibility: assessment, risk: matchingRisk }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload?.error?.message ?? "Proposal generation failed.");
      if (sectionKey && draft) {
        const definitions = proposalSections[type];
        const definition = definitions.find(item => item.key === sectionKey);
        const regenerated = payload.sections?.[0] as ProposalSection | undefined;
        if (!definition || !regenerated) throw new Error("The requested proposal section was not returned.");
        const current = appendProposalVersion(draft, `Before regenerating ${definition.title}`);
        const next = { ...current, sections: current.sections.map(section => section.key === sectionKey ? regenerated : section), updatedAt: new Date().toISOString() };
        if (type === "FINANCIAL" && sectionKey === "financial.itemized_quotation") next.pricingItems = (payload.pricingItems ?? []).map((item: { description: string; quantity: number | null; unit: string | null; sourcePageNumber: number; sourceQuote: string }) => ({ id: crypto.randomUUID(), description: item.description, quantity: item.quantity, unit: item.unit ?? "", unitPrice: null, taxPercent: null, sourcePageNumber: item.sourcePageNumber, sourceQuote: item.sourceQuote }));
        setDraft(next); dirty.current = true; setActiveSectionId(regenerated.id); setNotice("Section regenerated. Review the source labels before using it.");
      } else {
        const sections = payload.sections as ProposalSection[];
        const matrix = matrixFromEligibility(assessment);
        const createdAt = new Date().toISOString();
        const next: ProposalDraft = {
          id: crypto.randomUUID(), tenderId: selectedTender.id, tenderName: selectedTender.title, tenderReference: selectedTender.reference,
          companyId: company.id, companyName: company.basic.legalName || "Unnamed company", proposalType: type,
          title: `${proposalTypeLabels[type]} · ${selectedTender.title}`, status: "DRAFT",
          qualificationWarning: assessment?.overall !== "ELIGIBLE", sections,
          pricingItems: (payload.pricingItems ?? []).map((item: { description: string; quantity: number | null; unit: string | null; sourcePageNumber: number; sourceQuote: string }) => ({ id: crypto.randomUUID(), description: item.description, quantity: item.quantity, unit: item.unit ?? "", unitPrice: null, taxPercent: null, sourcePageNumber: item.sourcePageNumber, sourceQuote: item.sourceQuote })),
          complianceMatrix: matrix, eligibilitySummary: assessment, riskSummary: matchingRisk,
          createdAt, updatedAt: createdAt, approvedAt: null, versions: [],
        };
        next.versions = [{ version: 1, createdAt, note: "Initial generated draft", snapshot: proposalSnapshot(next) }];
        await saveProposal(next);
        dirty.current = false;
        setDraft(next); setProposals(current => [next, ...current.filter(item => item.id !== next.id)]); setActiveSectionId(sections[0]?.id ?? ""); setTab("EDITOR"); setSaveState("Saved locally");
        setNotice("Draft generated. Review and edit every section before use.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Proposal generation failed.");
    } finally { setGenerating(false); setRegenerating(""); }
  }

  async function saveDraft() {
    if (!draft) return;
    const next = appendProposalVersion({ ...draft, updatedAt: new Date().toISOString() }, "Manual save");
    try {
      await saveProposal(next); dirty.current = false; setDraft(next); setProposals(current => [next, ...current.filter(item => item.id !== next.id)]); setSaveState("Draft saved with version snapshot");
    } catch { setSaveState("Save failed · browser storage is unavailable"); }
  }

  function openProposal(id: string) {
    void getProposal(id).then(saved => {
      if (!saved) return;
      dirty.current = false; setDraft(saved); setSelectedTenderId(saved.tenderId); setProposalType(saved.proposalType); setEligibility(saved.eligibilitySummary); setActiveSectionId(saved.sections[0]?.id ?? ""); setTab("EDITOR"); setNotice(""); setError("");
    }).catch(() => setError("This saved draft could not be reopened."));
  }

  function startNew() {
    dirty.current = false; setDraft(null); setEligibility(null); setProposalType("TECHNICAL"); setActiveSectionId(""); setTab("EDITOR"); setError(""); setNotice("");
  }

  function updateSection(sectionId: string, update: (section: ProposalSection) => ProposalSection) {
    changeDraft(current => ({ ...current, sections: current.sections.map(section => section.id === sectionId ? update(section) : section) }));
  }

  function updateBlock(blockId: string, update: (block: ProposalBlock) => ProposalBlock) {
    if (!activeSection) return;
    updateSection(activeSection.id, section => ({ ...section, blocks: section.blocks.map(block => block.id === blockId ? update(block) : block) }));
  }

  function formatSelection(blockId: string, before: string, after = before) {
    const area = editorRefs.current[blockId];
    const block = activeSection?.blocks.find(item => item.id === blockId);
    if (!area || !block) return;
    const start = area.selectionStart, end = area.selectionEnd;
    const selection = block.content.slice(start, end) || "text";
    const nextText = `${block.content.slice(0, start)}${before}${selection}${after}${block.content.slice(end)}`;
    updateBlock(block.id, current => ({ ...current, content: nextText, contentType: "SUGGESTED", citations: [] }));
    requestAnimationFrame(() => { area.focus(); area.setSelectionRange(start + before.length, start + before.length + selection.length); });
  }

  function addSection() {
    if (!draft) return;
    const section: ProposalSection = { id: crypto.randomUUID(), key: `custom.${crypto.randomUUID()}`, title: "New section", blocks: [{ id: crypto.randomUUID(), content: "[REQUIRES INPUT] Add your content.", contentType: "REQUIRES_INPUT", citations: [] }], lastGeneratedAt: new Date().toISOString() };
    changeDraft(current => ({ ...current, sections: [...current.sections, section] })); setActiveSectionId(section.id); setTab("EDITOR");
  }

  function removeSection(id: string) {
    if (!draft) return;
    changeDraft(current => ({ ...current, sections: current.sections.filter(section => section.id !== id) }));
    if (activeSectionId === id) setActiveSectionId(draft.sections.find(section => section.id !== id)?.id ?? "");
  }

  function restoreVersion(version: ProposalDraft["versions"][number]) {
    if (!draft) return;
    const withVersion = restoreProposalVersion(draft, version);
    setDraft(withVersion); dirty.current = true; setActiveSectionId(withVersion.sections[0]?.id ?? ""); setTab("EDITOR");
  }

  async function approve() {
    if (!draft) return;
    const next = appendProposalVersion({ ...draft, status: "APPROVED", approvedAt: new Date().toISOString(), updatedAt: new Date().toISOString() }, "Manually approved by user");
    try { await saveProposal(next); dirty.current = false; setDraft(next); setProposals(current => [next, ...current.filter(item => item.id !== next.id)]); setApprovalPrompt(false); }
    catch { setError("Approval could not be saved to local storage."); }
  }

  async function exportStructured() {
    if (!draft) return;
    const next = { ...draft, status: "EXPORTED" as const, updatedAt: new Date().toISOString() };
    try {
      await saveProposal(next); dirty.current = false; setDraft(next); setProposals(current => [next, ...current.filter(item => item.id !== next.id)]);
      const blob = new Blob([JSON.stringify(next, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = `${next.id}-proposal.json`; link.click(); URL.revokeObjectURL(url);
      setNotice("Structured proposal data exported as JSON. PDF rendering is not included in this version.");
    } catch { setError("Proposal export could not be saved."); }
  }

  function updatePricing(items: ProposalPricingItem[]) { changeDraft(current => ({ ...current, pricingItems: items })); }

  if (loadingInputs) return <div className="panel flex min-h-64 items-center justify-center text-[11px] text-neutral-400"><LoaderCircle size={16} className="mr-2 animate-spin text-neutral-300"/>Loading proposal workspace…</div>;

  return <div className="space-y-5">
    {!draft && <section className="panel p-5 sm:p-6"><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-[13px] font-semibold text-neutral-100">Create a bid proposal draft</h2><p className="mt-1 text-[10px] leading-4 text-neutral-500">Review eligibility and risk warnings, then draft a proposal from the selected tender and company evidence.</p></div><button type="button" onClick={startNew} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/[.08] px-3 text-[10px] text-neutral-300 hover:bg-white/[.04]"><FilePlus2 size={12}/>New draft</button></div>
      <div className="grid gap-4 lg:grid-cols-2"><label className="block"><span className="mb-1.5 block text-[10px] text-neutral-400">Analyzed tender</span><select value={selectedTenderId} onChange={event => setSelectedTenderId(event.target.value)} className="h-10 w-full rounded-lg border border-white/[.08] bg-[#101010] px-3 text-[11px] text-neutral-200 outline-none"><option value="">Select analyzed tender</option>{tenders.map(tender => <option key={tender.id} value={tender.id}>{tender.title}{tender.reference ? ` · ${tender.reference}` : ""}</option>)}</select></label><label className="block"><span className="mb-1.5 block text-[10px] text-neutral-400">Company profile</span><div className="flex h-10 items-center justify-between rounded-lg border border-white/[.08] bg-[#101010] px-3 text-[11px] text-neutral-200">{company?.basic.legalName || "No company profile saved"}{company && <Link href="/company" className="text-[10px] text-neutral-200">Open profile</Link>}</div></label></div>
      <div className="mt-4"><p className="mb-2 text-[10px] text-neutral-400">Proposal type</p><div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">{allProposalTypes.map(type => <button key={type} type="button" onClick={() => setProposalType(type)} className={`rounded-lg border p-3 text-left transition ${proposalType === type ? "border-neutral-300/25 bg-neutral-400/[.08] text-neutral-100" : "border-white/[.06] bg-white/[.015] text-neutral-400 hover:bg-white/[.04]"}`}><span className="block text-[10px] font-semibold">{proposalTypeLabels[type]}</span><span className="mt-1 block text-[9px] text-neutral-500">{proposalSections[type].length} structured sections</span></button>)}</div></div>

      {selectedTender && !selectedTender.extractionComplete && <div className="mt-4 rounded-lg border border-amber-300/15 bg-amber-300/[.04] p-3 text-[10px] leading-5 text-amber-100">This saved tender does not include complete original page text. Re-upload and analyze it before proposal generation.</div>}
      {selectedTender && eligibility && eligibility.overall !== "ELIGIBLE" && <div className="mt-4 flex items-start gap-2 rounded-lg border border-rose-300/15 bg-rose-300/[.04] p-3 text-[10px] leading-5 text-rose-100"><ShieldAlert size={14} className="mt-0.5 shrink-0"/><div><b>{eligibility.overall === "NOT_ELIGIBLE" ? "Mandatory eligibility failure" : "Qualification needs verification"}</b><p className="mt-1 text-rose-100/70">{eligibility.mandatory.failed} failed · {eligibility.mandatory.missing} missing · {eligibility.mandatory.needsReview + eligibility.mandatory.unclassified} review/unclear. Drafting remains available, and the proposal will carry a qualification warning.</p></div></div>}
      {selectedTender && !risk && <div className="mt-3 rounded-lg border border-amber-300/10 bg-amber-300/[.025] p-3 text-[10px] leading-4 text-neutral-400">No saved risk assessment for this tender. Proposal drafting can continue, but risk mitigation sections may need manual review.</div>}
      {(!tenders.length || !company) && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[.06] bg-white/[.02] p-3 text-[10px] text-neutral-400"><span>{!company ? "Create a company profile before drafting." : "Analyze a tender PDF before drafting."}</span><Link href={!company ? "/company" : "/analyzer"} className="inline-flex items-center gap-1 text-neutral-200">{!company ? "Company Profile" : "Tender Analyzer"}<ArrowUpRight size={12}/></Link></div>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="max-w-xl text-[10px] leading-4 text-neutral-600">Company profile and supporting document text are sent to the server and configured Gemini model for drafting. Tender and company documents are treated as untrusted sources.</p><button type="button" onClick={() => void generate()} disabled={generating || !company || !selectedTender?.extractionComplete} className="inline-flex h-10 items-center gap-2 rounded-lg bg-white text-black hover:bg-neutral-200 disabled:bg-neutral-500 disabled:text-neutral-300 px-4 text-[11px] font-semibold transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45">{generating ? <LoaderCircle size={14} className="animate-spin"/> : <Sparkles size={14}/>} {generating ? "Generating draft…" : "Generate proposal draft"}</button></div>
    </section>}

    {error && <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-400/20 bg-rose-400/[.06] p-3 text-[10px] leading-5 text-rose-200"><AlertCircle size={14} className="mt-0.5 shrink-0"/>{error}</div>}
    {notice && <div role="status" className="rounded-lg border border-neutral-300/10 bg-neutral-300/[.035] p-3 text-[10px] leading-5 text-neutral-100/80">{notice}</div>}

    {draft && <>
      <section className="panel flex flex-wrap items-center justify-between gap-4 p-4"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><StatusPill value={draft.status}/><span className="text-[10px] text-neutral-600">{draft.id}</span><span className="text-[10px] text-neutral-600">v{draft.versions.at(-1)?.version ?? 1}</span></div><input value={draft.title} onChange={event => changeDraft(current => ({ ...current, title: event.target.value }))} className="mt-2 w-full max-w-2xl bg-transparent text-[14px] font-semibold text-neutral-100 outline-none"/><p className="mt-1 truncate text-[10px] text-neutral-500">{draft.companyName} · {draft.tenderName}{draft.tenderReference ? ` · ${draft.tenderReference}` : ""}</p></div><div className="flex flex-wrap items-center gap-2"><span className="mr-1 text-[10px] text-neutral-600">{saveState}</span><button type="button" onClick={saveDraft} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-white/[.08] px-3 text-[10px] text-neutral-200 hover:bg-white/[.04]"><Save size={12}/>Save draft</button><button type="button" onClick={() => void exportStructured()} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300/15 bg-neutral-300/[.05] px-3 text-[10px] text-neutral-100 hover:bg-neutral-300/[.09]"><ArrowDownToLine size={12}/>Export JSON</button></div></section>

      {draft.qualificationWarning && <div className="flex items-start gap-2 rounded-lg border border-amber-300/15 bg-amber-300/[.04] p-3 text-[10px] leading-5 text-amber-100"><AlertCircle size={14} className="mt-0.5 shrink-0"/>Qualification warning: mandatory eligibility is failed or unverified. This proposal remains a draft and should not be submitted without resolving the listed requirements.</div>}
      {approvalPrompt && <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-300/15 bg-rose-300/[.04] p-3"><p className="text-[10px] text-rose-100">Confirm that you have reviewed this proposal and want to mark it approved.</p><div className="flex gap-2"><button type="button" onClick={() => setApprovalPrompt(false)} className="rounded-lg border border-white/[.08] px-3 py-2 text-[10px] text-neutral-300">Cancel</button><button type="button" onClick={() => void approve()} className="rounded-lg bg-emerald-500/80 px-3 py-2 text-[10px] font-semibold text-white">Confirm approval</button></div></div>}

      <div className="grid gap-5 xl:grid-cols-[235px_minmax(0,1fr)]"><aside className="space-y-4"><section className="panel p-3"><div className="mb-2 flex items-center justify-between px-1"><p className="text-[10px] font-bold uppercase tracking-wider text-neutral-500">Document outline</p><button type="button" onClick={addSection} aria-label="Add proposal section" className="rounded p-1 text-neutral-500 hover:bg-white/[.05] hover:text-neutral-200"><Plus size={13}/></button></div><nav className="space-y-1">{draft.sections.map(section => <div key={section.id} className={`group flex items-center rounded-lg ${activeSection?.id === section.id ? "bg-neutral-400/[.08] text-neutral-100" : "text-neutral-400 hover:bg-white/[.03]"}`}><button type="button" onClick={() => { setActiveSectionId(section.id); setTab("EDITOR"); }} className="min-w-0 flex-1 px-2.5 py-2 text-left text-[10px]">{section.title}</button><button type="button" onClick={() => removeSection(section.id)} aria-label={`Remove ${section.title}`} className="mr-1 rounded p-1 text-neutral-600 opacity-0 hover:text-rose-300 group-hover:opacity-100"><Trash2 size={11}/></button></div>)}</nav><button type="button" onClick={() => { setDraft(null); setError(""); }} className="mt-3 w-full rounded-lg border border-white/[.06] px-2 py-2 text-[10px] text-neutral-500 hover:bg-white/[.03]">Create another proposal</button></section>
          {eligibility && <section className="panel p-3"><p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-neutral-500">Eligibility · separate</p><StatusPill value={eligibility.overall}/><p className="mt-2 text-[10px] text-neutral-500">Suitability {eligibility.suitability.assessedRequirements ? `${eligibility.suitability.score}/100` : "not scored"}</p></section>}
          {risk && <section className="panel p-3"><p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-neutral-500">Risk · separate</p><p className="text-lg font-semibold text-neutral-200">{risk.scores.overall}<small className="ml-1 text-[10px] text-neutral-500">/100</small></p><p className="text-[10px] text-neutral-500">Risk score</p></section>}
        </aside>

        <section className="min-w-0 space-y-4"><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-1 rounded-lg border border-white/[.06] bg-white/[.015] p-1">{tabs.map(item => <button key={item.id} type="button" onClick={() => setTab(item.id)} className={`rounded-md px-2.5 py-1.5 text-[10px] font-medium transition ${tab === item.id ? "bg-neutral-400/[.12] text-neutral-100" : "text-neutral-500 hover:text-neutral-200"}`}>{item.label}</button>)}</div><div className="flex gap-2">{draft.status !== "IN_REVIEW" && <button type="button" onClick={() => changeDraft(current => ({ ...current, status: "IN_REVIEW" }))} className="h-8 rounded-lg border border-white/[.08] px-3 text-[10px] text-neutral-300">Send to review</button>}{draft.status !== "APPROVED" && <button type="button" onClick={() => setApprovalPrompt(true)} className="h-8 rounded-lg border border-emerald-300/15 bg-emerald-300/[.04] px-3 text-[10px] font-semibold text-emerald-200">Mark approved</button>}</div></div>

          {tab === "EDITOR" && <section className="panel p-5 sm:p-6">{activeSection ? <><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><input value={activeSection.title} onChange={event => updateSection(activeSection.id, section => ({ ...section, title: event.target.value }))} className="min-w-0 flex-1 bg-transparent text-[13px] font-semibold text-neutral-100 outline-none"/><button type="button" disabled={!!regenerating || !selectedTender} onClick={() => void generate(draft.proposalType, activeSection.key)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-neutral-300/15 px-2.5 text-[10px] text-neutral-100 disabled:opacity-40">{regenerating === activeSection.key ? <LoaderCircle size={11} className="animate-spin"/> : <RefreshCw size={11}/>}Regenerate section</button></div>
            <div className="space-y-3">{activeSection.blocks.map((block, index) => <div key={block.id} className="rounded-xl border border-white/[.06] bg-neutral-950/20 p-3"><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><StatusPill value={block.contentType}/>{block.contentType === "VERIFIED_FACT" && <span className="text-[9px] text-neutral-600">Source text matched; document authenticity is not verified</span>}</div><div className="flex gap-1"><button type="button" onClick={() => formatSelection(block.id, "**")} aria-label="Bold selection" className="rounded p-1.5 text-neutral-500 hover:bg-white/[.05] hover:text-neutral-200"><Bold size={12}/></button><button type="button" onClick={() => formatSelection(block.id, "*")} aria-label="Italic selection" className="rounded p-1.5 text-neutral-500 hover:bg-white/[.05] hover:text-neutral-200"><Italic size={12}/></button><button type="button" onClick={() => formatSelection(block.id, "\n- ", "")} aria-label="Create bullet" className="rounded p-1.5 text-neutral-500 hover:bg-white/[.05] hover:text-neutral-200"><List size={12}/></button>{activeSection.blocks.length > 1 && <button type="button" onClick={() => updateSection(activeSection.id, section => ({ ...section, blocks: section.blocks.filter(row => row.id !== block.id) }))} aria-label={`Remove block ${index + 1}`} className="rounded p-1.5 text-neutral-600 hover:text-rose-300"><Trash2 size={12}/></button>}</div></div><textarea ref={element => { editorRefs.current[block.id] = element; }} value={block.content} onChange={event => updateBlock(block.id, current => ({ ...current, content: event.target.value, contentType: "SUGGESTED", citations: [] }))} rows={Math.max(4, Math.min(12, block.content.split("\n").length + 2))} className="w-full resize-y rounded-lg border border-white/[.06] bg-white/[.015] p-3 text-[11px] leading-6 text-neutral-200 outline-none focus:border-neutral-300/25"/>{block.citations.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{block.citations.map((citation, citationIndex) => <span key={`${citation.reference}-${citationIndex}`} title={citation.quote} className="rounded-md border border-neutral-300/[.09] bg-neutral-300/[.025] px-2 py-1 text-[9px] text-neutral-100/75">{citation.reference}</span>)}</div>}</div>)}</div>
            <button type="button" onClick={() => updateSection(activeSection.id, section => ({ ...section, blocks: [...section.blocks, { id: crypto.randomUUID(), content: "[REQUIRES INPUT] Add source-supported content.", contentType: "REQUIRES_INPUT", citations: [] }] }))} className="mt-3 inline-flex items-center gap-1.5 text-[10px] text-neutral-200"><Plus size={12}/>Add content block</button>
          </> : <div className="py-14 text-center text-[10px] text-neutral-500">Add a section to begin editing.</div>}</section>}

          {tab === "PREVIEW" && <section className="panel p-6 sm:p-9"><div className="mx-auto max-w-3xl"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-neutral-200">{proposalTypeLabels[draft.proposalType]}</p><h2 className="mt-2 border-b border-white/[.08] pb-4 text-xl font-semibold text-neutral-100">{draft.title}</h2><p className="mt-2 text-[10px] text-neutral-500">{draft.companyName} · {draft.tenderName} · {draft.tenderReference ?? "Reference not specified"}</p>{draft.qualificationWarning && <p className="mt-4 rounded-md border border-amber-300/15 bg-amber-300/[.04] p-2 text-[10px] text-amber-100">Qualification requires review. This draft is not approved for submission.</p>}<div className="mt-6 space-y-7">{draft.sections.map(section => <article key={section.id}><h3 className="mb-2 text-[12px] font-semibold text-neutral-100">{section.title}</h3>{section.blocks.map(block => <div key={block.id} className="mb-3"><ProposalMarkdown content={block.content}/>{block.contentType !== "SUGGESTED" && <p className="mt-1 text-[9px] uppercase tracking-wider text-neutral-600">{block.contentType.replaceAll("_", " ")}</p>}</div>)}</article>)}</div>{draft.proposalType === "FINANCIAL" && <div className="mt-8"><PricingTable items={draft.pricingItems} onChange={() => {}} readOnly/></div>}</div></section>}

          {tab === "PRICING" && <div className="space-y-3"><PricingTable items={draft.pricingItems} onChange={updatePricing}/><div className="flex items-start gap-2 rounded-lg border border-amber-300/10 bg-amber-300/[.025] p-3 text-[10px] leading-4 text-neutral-400"><AlertCircle size={12} className="mt-0.5 shrink-0 text-amber-200"/>No price suggestions are generated without item-level cost data. Enter verified cost and tax inputs manually; totals use the entered quantities and rates.</div></div>}

          {tab === "COMPLIANCE" && <section className="panel overflow-hidden"><div className="border-b border-white/[.06] p-4"><h2 className="text-[11px] font-semibold text-neutral-200">Tender compliance matrix</h2><p className="mt-1 text-[10px] text-neutral-500">Derived from the saved eligibility assessment; statuses remain separate from proposal prose.</p></div>{draft.complianceMatrix.length ? <div className="overflow-x-auto"><table className="w-full min-w-[820px] text-left"><thead><tr className="border-b border-white/[.05] text-[9px] uppercase tracking-wider text-neutral-600"><th className="px-3 py-2 pl-4">Tender requirement</th><th className="px-3 py-2">Required</th><th className="px-3 py-2">Company response</th><th className="px-3 py-2">Evidence</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Tender clause</th></tr></thead><tbody>{draft.complianceMatrix.map((item, index) => <tr key={`${index}-${item.requirement}`} className="border-b border-white/[.04] align-top"><td className="max-w-56 px-3 py-3 pl-4 text-[10px] leading-4 text-neutral-300">{item.requirement}</td><td className="px-3 py-3 text-[10px] text-neutral-400">{item.mandatory === null ? "Review" : item.mandatory ? "Mandatory" : "Optional"}</td><td className="max-w-44 px-3 py-3 text-[10px] text-neutral-400">{item.companyResponse ?? "[REQUIRES INPUT]"}</td><td className="max-w-48 px-3 py-3 text-[10px] text-neutral-400">{item.supportingEvidence.map(evidence => `${evidence.documentName} · ${evidence.pageReference}`).join("; ") || "[REQUIRES INPUT]"}</td><td className="px-3 py-3"><StatusPill value={item.complianceStatus}/></td><td className="max-w-48 px-3 py-3 text-[10px] text-neutral-200/70">{item.tenderPageNumbers.map(page => `Page ${page}`).join(", ")}{item.clauseReference ? ` · “${item.clauseReference}”` : ""}</td></tr>)}</tbody></table></div> : <div className="p-8 text-center text-[10px] text-neutral-500">No eligibility assessment was available. Generate a compliance assessment before completing this matrix.</div>}</section>}

          {tab === "HISTORY" && <section className="panel p-5"><div className="mb-4 flex items-center gap-2"><History size={14} className="text-neutral-300"/><h2 className="text-[11px] font-semibold text-neutral-200">Version history</h2></div><div className="space-y-2">{draft.versions.slice().reverse().map(version => <div key={version.version} className="flex flex-wrap items-center gap-3 rounded-lg border border-white/[.05] p-3"><span className="grid h-8 w-8 place-items-center rounded-lg bg-neutral-400/[.07] text-[10px] font-semibold text-neutral-200">v{version.version}</span><div className="min-w-0 flex-1"><b className="block text-[10px] font-medium text-neutral-200">{version.note}</b><span className="mt-1 block text-[9px] text-neutral-600">{new Date(version.createdAt).toLocaleString()}</span></div><button type="button" onClick={() => restoreVersion(version)} className="rounded-md border border-white/[.07] px-2.5 py-1.5 text-[10px] text-neutral-400 hover:text-neutral-200">Restore</button></div>)}</div></section>}
        </section></div>
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-[10px] text-neutral-600">Draft content must be reviewed by a person. Approval is manual and does not submit a bid.</p>{draft.status !== "APPROVED" && <button type="button" onClick={() => setApprovalPrompt(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600/80 px-3 text-[10px] font-semibold text-white"><BadgeCheck size={12}/>Approve after review</button>}</div>
    </>}

    {!draft && !tenders.length && <section className="panel flex min-h-48 flex-col items-center justify-center p-6 text-center"><FileText size={22} className="text-neutral-200"/><h2 className="mt-3 text-[11px] font-semibold text-neutral-200">Analyze a tender to start a proposal</h2><p className="mt-1 max-w-sm text-[10px] leading-5 text-neutral-500">Proposal drafts use saved AI analysis and original page text to keep requirements and citations traceable.</p><Link href="/analyzer" className="mt-3 inline-flex items-center gap-1 text-[10px] text-neutral-200">Open Tender Analyzer<ArrowUpRight size={12}/></Link></section>}

    {currentProposalList.length > 0 && <section className="panel p-4"><div className="mb-3 flex items-center justify-between gap-3"><div><h2 className="text-[11px] font-semibold text-neutral-200">Saved proposal drafts</h2><p className="mt-1 text-[10px] text-neutral-600">Saved to this account or browser workspace</p></div><select aria-label="Reopen a proposal draft" value={draft?.id ?? ""} onChange={event => event.target.value && openProposal(event.target.value)} className="h-9 min-w-60 rounded-lg border border-white/[.08] bg-[#101010] px-2.5 text-[10px] text-neutral-300"><option value="">Open saved draft</option>{currentProposalList.map(proposal => <option key={proposal.id} value={proposal.id}>{proposal.title} · {proposal.status}</option>)}</select></div></section>}
  </div>;
}
