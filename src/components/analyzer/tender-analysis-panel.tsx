"use client";

import { useState } from "react";
import { AlertCircle, BrainCircuit, ChevronDown, LoaderCircle, RotateCw, Sparkles } from "lucide-react";
import type { PdfExtractionResult } from "@/types/pdf";
import type { TenderAnalysis } from "@/types/tender-analysis";
import { saveTenderAnalysis } from "@/lib/tender-storage";

interface AnalysisResponse {
  ok: true;
  documentName: string;
  model: string;
  totalChunks: number;
  analyzedPages: number[];
  analysis: TenderAnalysis;
}

type Evidence = TenderAnalysis["generalInformation"]["tenderTitle"] | TenderAnalysis["eligibilityRequirements"]["companyRegistration"]["items"][number];
type Fact = TenderAnalysis["generalInformation"]["tenderTitle"];

function label(key: string) {
  return key.replace(/([A-Z])/g, " $1").replace(/^./, letter => letter.toUpperCase());
}

function EvidenceCard({ item, pageReferences }: { item: Evidence | Fact; pageReferences: Map<number, string> }) {
  return <div className="rounded-lg border border-white/[.06] bg-white/[.015] p-3">
    <div className="flex flex-wrap items-start justify-between gap-2"><p className="min-w-0 flex-1 text-[11px] font-medium leading-5 text-neutral-200">{item.value ?? "Not specified"}</p><span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${item.confidence === "high" ? "bg-emerald-400/10 text-emerald-300" : item.confidence === "medium" ? "bg-amber-400/10 text-amber-200" : "bg-white/[.06] text-neutral-400"}`}>{item.confidence} confidence</span></div>
    {item.explanation && <p className="mt-1.5 text-[10px] leading-4 text-neutral-400">{item.explanation}</p>}
    {item.supportingQuote && <blockquote className="mt-2 border-l-2 border-neutral-400/50 pl-2.5 text-[10px] italic leading-4 text-neutral-300">“{item.supportingQuote}”</blockquote>}
    {item.sourcePageNumbers.length > 0 && <p className="mt-2 text-[10px] text-neutral-200/80">Source: {item.sourcePageNumbers.map(number => pageReferences.get(number) ?? `Page ${number}`).join(", ")}</p>}
    {"requiresReview" in item && item.requiresReview && <div className="mt-2 rounded-md border border-amber-300/15 bg-amber-300/[.05] p-2 text-[10px] text-amber-100"><b>Review conflicting values:</b>{item.conflictingFindings.map((finding, index) => <div key={`${finding.value}-${index}`} className="mt-1">{finding.value} — {finding.sourcePageNumbers.map(number => pageReferences.get(number) ?? `Page ${number}`).join(", ")}{finding.supportingQuote ? ` · “${finding.supportingQuote}”` : ""}</div>)}</div>}
  </div>;
}

function EvidenceGroup({ title, value, pageReferences }: { title: string; value: unknown; pageReferences: Map<number, string> }) {
  const evidence = value && typeof value === "object" && "items" in value
    ? (value as { items: Evidence[] }).items
    : Array.isArray(value) ? value as Evidence[] : [value as Evidence];
  const fact = !Array.isArray(value) && value && typeof value === "object" && "value" in value ? value as Fact : null;
  const rows = fact ? (fact.value || fact.requiresReview ? [fact] : []) : evidence.filter(item => item?.value);
  return <details className="group rounded-xl border border-white/[.06] bg-neutral-950/30" open={rows.length > 0}>
    <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3"><span className="text-[11px] font-semibold text-neutral-200">{title}</span><span className="flex items-center gap-2"><span className="text-[10px] text-neutral-500">{rows.length ? `${rows.length} finding${rows.length === 1 ? "" : "s"}` : "Not specified"}</span><ChevronDown size={13} className="text-neutral-500 transition group-open:rotate-180"/></span></summary>
    <div className="space-y-2 border-t border-white/[.05] p-3">{rows.length ? rows.map((item, index) => <EvidenceCard key={`${item.value}-${index}`} item={item} pageReferences={pageReferences}/>) : <p className="px-1 py-2 text-[10px] text-neutral-500">No matching information was found in the document.</p>}</div>
  </details>;
}

export function TenderAnalysisPanel({ result }: { result: PdfExtractionResult }) {
  const [data, setData] = useState<AnalysisResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function analyze() {
    setLoading(true);
    setError("");
    setData(null);
    try {
      const response = await fetch("/api/analyze-tender", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          document: result.document,
          extraction: {
            status: result.extraction.status,
            totalPages: result.extraction.totalPages,
            pages: result.extraction.pages.map(({ pageNumber, pageLabel, reference, text }) => ({ pageNumber, pageLabel, reference, text })),
          },
        }),
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload?.error?.message ?? "Tender analysis failed. Retry the request.");
      setData(payload as AnalysisResponse);
      const analysis = payload.analysis as TenderAnalysis;
      try {
        await saveTenderAnalysis({
          id: crypto.randomUUID(),
          name: result.document.name,
          title: analysis.generalInformation.tenderTitle.value ?? result.document.name,
          reference: analysis.generalInformation.tenderReferenceNumber.value,
          analyzedAt: new Date().toISOString(),
          pageReferences: result.extraction.pages.map(page => ({ pageNumber: page.pageNumber, reference: page.reference })),
          pages: result.extraction.pages.map(page => ({ pageNumber: page.pageNumber, pageLabel: page.pageLabel, reference: page.reference, text: page.text })),
          extractionComplete: result.extraction.status === "complete" && result.extraction.pages.length === result.extraction.totalPages,
          documentPath: result.storagePath,
          analysis,
        });
      } catch {
        setError("Analysis completed, but this browser could not save it for eligibility checking. Check local storage permissions and retry.");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Tender analysis failed. Retry the request.");
    } finally {
      setLoading(false);
    }
  }

  const pageReferences = new Map(result.extraction.pages.map(page => [page.pageNumber, page.reference]));
  const hasText = result.extraction.status === "complete" && result.extraction.characterCount > 0;
  const sections = data ? Object.entries(data.analysis) : [];

  return <section className="panel xl:col-span-2">
    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[.06] p-5 sm:p-6"><div className="flex items-start gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-neutral-400/[.09] text-neutral-200"><BrainCircuit size={17}/></span><div><h2 className="text-[13px] font-semibold text-neutral-100">Tender intelligence</h2><p className="mt-1 max-w-2xl text-[10px] leading-4 text-neutral-500">Extracted facts are tied to source pages and quotations. Conflicting values are flagged for review.</p></div></div><button type="button" onClick={analyze} disabled={!hasText || loading} className="inline-flex h-9 items-center gap-2 rounded-lg bg-white text-black hover:bg-neutral-200 disabled:bg-neutral-500 disabled:text-neutral-300 px-3.5 text-[11px] font-semibold transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45">{loading ? <LoaderCircle size={13} className="animate-spin"/> : data ? <RotateCw size={13}/> : <Sparkles size={13}/>} {loading ? "Analyzing document…" : data ? "Analyze again" : "Analyze tender"}</button></div>
    {!hasText && <div className="m-5 flex items-center gap-2 rounded-lg border border-amber-300/15 bg-amber-300/[.04] p-3 text-[10px] text-amber-100"><AlertCircle size={14}/> Selectable text is unavailable. OCR is required before AI analysis.</div>}
    {error && <div role="alert" className="m-5 flex items-start gap-2 rounded-lg border border-rose-400/20 bg-rose-400/[.06] p-3 text-[10px] leading-5 text-rose-200"><AlertCircle size={14} className="mt-0.5 shrink-0"/>{error}</div>}
    {loading && <div className="m-5 flex items-center gap-3 rounded-xl border border-neutral-300/10 bg-neutral-300/[.035] p-4"><LoaderCircle size={15} className="animate-spin text-neutral-300"/><p className="text-[10px] leading-5 text-neutral-400">Reading {result.extraction.totalPages} pages in source-preserving sections. This can take a few minutes for long tenders.</p></div>}
    {data && <div className="p-4 sm:p-5"><div className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-neutral-500"><span>{data.documentName}</span><span>{data.totalChunks} sections analyzed</span><span>{data.analyzedPages.length} cited pages</span><span>Model {data.model}</span></div><div className="space-y-2">{sections.map(([sectionName, fields]) => <div key={sectionName} className="rounded-xl border border-neutral-300/[.08] bg-neutral-300/[.025] p-3"><h3 className="mb-2 px-1 text-[10px] font-bold uppercase tracking-wider text-neutral-200">{label(sectionName)}</h3><div className="space-y-2">{Object.entries(fields as Record<string, unknown>).map(([fieldName, value]) => <EvidenceGroup key={fieldName} title={label(fieldName)} value={value} pageReferences={pageReferences}/>)}</div></div>)}</div><p className="mt-4 text-[10px] leading-4 text-neutral-600">AI extraction can miss context. Verify each cited passage in the source tender before relying on a finding.</p></div>}
    {!data && !loading && !error && hasText && <div className="px-5 py-8 text-center"><p className="text-[11px] text-neutral-400">Ready to analyze {result.extraction.totalPages} pages of selectable text.</p><p className="mt-1 text-[10px] text-neutral-600">Document text is sent to the configured Gemini model for structured extraction.</p></div>}
  </section>;
}
