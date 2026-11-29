"use client";

import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { AlertCircle, Check, FileSearch2, FileText, LoaderCircle, Search, ShieldCheck, Trash2, UploadCloud, X } from "lucide-react";
import type { PdfExtractionResult } from "@/types/pdf";
import { MAX_PDF_BYTES } from "@/lib/pdf-constants";
import { TenderAnalysisPanel } from "@/components/analyzer/tender-analysis-panel";

type UploadState = "empty" | "ready" | "uploading" | "extracting" | "complete" | "error";
type ApiResponse = ({ ok: true } & PdfExtractionResult) | { ok: false; error: { code: string; message: string } };

const formatSize = (bytes: number) => bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(2)} MB` : `${Math.max(1, Math.ceil(bytes / 1024))} KB`;

function HighlightedText({ text, query }: { text: string; query: string }) {
  const term = query.trim();
  if (!term) return <>{text}</>;
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return <>{text.split(new RegExp(`(${escaped})`, "ig")).map((part, index) => part.toLowerCase() === term.toLowerCase()
    ? <mark key={`${index}-${part}`} className="rounded bg-neutral-400/30 px-0.5 text-neutral-100">{part}</mark>
    : <span key={`${index}-${part.slice(0, 12)}`}>{part}</span>)}</>;
}

function sendPdf(file: File, onProgress: (percent: number) => void, onUploaded: () => void, xhrRef: React.MutableRefObject<XMLHttpRequest | null>): Promise<ApiResponse> {
  return new Promise((resolve, reject) => {
    const form = new FormData();
    form.append("file", file, file.name);
    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;
    xhr.open("POST", "/api/analyze");
    xhr.responseType = "json";
    xhr.upload.onprogress = event => {
      if (event.lengthComputable) onProgress(Math.min(100, Math.round(event.loaded / event.total * 100)));
    };
    xhr.upload.onload = onUploaded;
    xhr.onload = () => {
      const payload = xhr.response as ApiResponse | null;
      if (payload && typeof payload === "object") resolve(payload);
      else reject(new Error(`The server returned an unreadable response (${xhr.status}).`));
    };
    xhr.onerror = () => reject(new Error("The upload could not reach TenderLens. Check your connection and try again."));
    xhr.onabort = () => reject(new Error("Upload cancelled."));
    xhr.send(form);
  });
}

export function PdfUploadWorkspace() {
  const inputRef = useRef<HTMLInputElement>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<PdfExtractionResult | null>(null);
  const [state, setState] = useState<UploadState>("empty");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [dragging, setDragging] = useState(false);

  async function chooseFile(candidate?: File) {
    if (!candidate) return;
    setError("");
    if (!candidate.name.toLowerCase().endsWith(".pdf") || (candidate.type && candidate.type !== "application/pdf")) {
      setError("Only PDF files are accepted. Choose a file with a .pdf extension.");
      return;
    }
    if (candidate.size > MAX_PDF_BYTES) {
      setError("This file is larger than 19 MiB. Choose a smaller PDF.");
      return;
    }
    if (candidate.size === 0) {
      setError("This file is empty. Choose a PDF that contains a document.");
      return;
    }
    try {
      const signature = await candidate.slice(0, 5).text();
      if (signature !== "%PDF-") {
        setError("The file does not have a PDF signature. Choose a valid PDF document.");
        return;
      }
    } catch {
      setError("TenderLens could not read this file. Try selecting it again.");
      return;
    }
    xhrRef.current?.abort();
    xhrRef.current = null;
    setFile(candidate);
    setResult(null);
    setQuery("");
    setProgress(0);
    setState("ready");
  }

  function onInputChange(event: ChangeEvent<HTMLInputElement>) {
    void chooseFile(event.target.files?.[0]);
    event.currentTarget.value = "";
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    if (event.dataTransfer.files.length > 1) {
      setError("Choose one PDF at a time.");
      return;
    }
    void chooseFile(event.dataTransfer.files[0]);
  }

  function removeFile() {
    xhrRef.current?.abort();
    xhrRef.current = null;
    setFile(null);
    setResult(null);
    setProgress(0);
    setQuery("");
    setError("");
    setState("empty");
  }

  async function uploadAndExtract() {
    if (!file) return;
    setError("");
    setResult(null);
    setProgress(0);
    setState("uploading");
    try {
      const payload = await sendPdf(file, setProgress, () => setState("extracting"), xhrRef);
      xhrRef.current = null;
      if (!payload.ok) throw new Error(payload.error.message);
      setResult(payload);
      setState("complete");
    } catch (cause) {
      if (cause instanceof Error && cause.message === "Upload cancelled.") return;
      xhrRef.current = null;
      setError(cause instanceof Error ? cause.message : "PDF processing failed. Try again.");
      setState("error");
    }
  }

  const extracted = result?.extraction;
  const pages = extracted?.pages ?? [];
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const visiblePages = pages.filter(page => !normalizedQuery || page.text.toLocaleLowerCase().includes(normalizedQuery));
  const matchCount = normalizedQuery ? (extracted?.fullText.toLocaleLowerCase().split(normalizedQuery).length ?? 1) - 1 : 0;
  const busy = state === "uploading" || state === "extracting";

  return <div className="grid gap-5 xl:grid-cols-[1.12fr_.88fr]">
    <section className="panel p-5 sm:p-7">
      <div className="mb-4 flex items-start justify-between gap-3"><div><h2 className="text-[13px] font-semibold text-neutral-200">Upload tender document</h2><p className="mt-1 text-[11px] text-neutral-500">PDF only · Maximum file size 19 MiB</p></div><span className="flex items-center gap-1.5 rounded-full border border-white/[.07] bg-white/[.025] px-2.5 py-1 text-[10px] text-neutral-400"><ShieldCheck size={11}/> Private document handling</span></div>
      <input ref={inputRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={onInputChange}/>
      <div onDragOver={event => { event.preventDefault(); setDragging(true); }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }} onDrop={onDrop} onClick={() => inputRef.current?.click()} role="button" tabIndex={0} onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); inputRef.current?.click(); } }} className={`subtle-grid flex min-h-[220px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-6 text-center transition ${dragging ? "border-neutral-300 bg-neutral-400/[.08]" : "border-neutral-700/70 hover:border-neutral-300/50 hover:bg-neutral-200/[.025]"}`}>
        <span className="grid h-12 w-12 place-items-center rounded-2xl border border-neutral-300/15 bg-neutral-400/[.08] text-neutral-300"><UploadCloud size={21}/></span>
        <p className="mt-4 text-[13px] font-medium text-neutral-200">Drop your tender PDF here</p><p className="mt-1.5 text-[11px] text-neutral-500">or <span className="text-neutral-300">browse files</span> from your device</p><p className="mt-4 text-[10px] text-neutral-600">PDF · Up to 19 MiB · One file at a time</p>
      </div>

      {file && <div className="mt-4 rounded-xl border border-white/[.07] bg-white/[.02] p-3.5"><div className="flex items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-rose-400/10 text-rose-300"><FileText size={16}/></span><span className="min-w-0 flex-1"><b className="block truncate text-[11px] font-medium text-neutral-200">{file.name}</b><small className="mt-1 block text-[10px] text-neutral-500">{formatSize(file.size)} · {extracted ? `${extracted.totalPages} pages` : "Page count pending extraction"}</small></span>{extracted && <span className="flex items-center gap-1 rounded-full bg-emerald-400/[.08] px-2 py-1 text-[10px] text-emerald-300"><Check size={11}/> Extracted</span>}<button type="button" onClick={event => { event.stopPropagation(); removeFile(); }} aria-label="Remove document" disabled={busy} className="rounded p-1.5 text-neutral-500 transition hover:bg-white/[.06] hover:text-rose-300 disabled:opacity-40"><Trash2 size={14}/></button></div>
        {(state === "uploading" || state === "extracting") && <div className="mt-4"><div className="mb-1.5 flex justify-between text-[10px]"><span className="text-neutral-400">{state === "uploading" ? "Uploading PDF" : "Upload complete · Extracting page text"}</span><span className="text-neutral-200">{state === "uploading" ? `${progress}%` : "Processing"}</span></div><div className="h-1.5 overflow-hidden rounded-full bg-white/[.07]"><div className={`h-full rounded-full bg-gradient-to-r from-neutral-400 to-neutral-400 transition-[width] duration-200 ${state === "extracting" ? "w-full animate-pulse" : ""}`} style={state === "uploading" ? { width: `${progress}%` } : undefined}/></div></div>}
      </div>}

      {error && <div role="alert" className="mt-4 flex items-start gap-2 rounded-xl border border-rose-400/20 bg-rose-400/[.06] p-3 text-[11px] leading-5 text-rose-200"><AlertCircle size={15} className="mt-0.5 shrink-0"/>{error}</div>}
      <div className="mt-4 flex flex-wrap gap-2"><button type="button" onClick={uploadAndExtract} disabled={!file || busy} className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-[11px] font-semibold text-black transition hover:bg-neutral-200 disabled:cursor-not-allowed disabled:bg-neutral-800 disabled:text-neutral-500">{busy ? <LoaderCircle size={14} className="animate-spin"/> : <FileSearch2 size={14}/>} {state === "complete" ? "Extract again" : "Upload & extract text"}</button>{file && <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} className="h-10 rounded-lg border border-white/[.08] px-3.5 text-[11px] font-medium text-neutral-300 transition hover:bg-white/[.04] disabled:opacity-50">Replace file</button>}{busy && <button type="button" onClick={removeFile} className="h-10 rounded-lg border border-white/[.08] px-3.5 text-[11px] text-neutral-400 hover:bg-white/[.04]">Cancel</button>}</div>
      <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-white/[.06] bg-white/[.02] p-3"><ShieldCheck size={15} className="mt-0.5 shrink-0 text-neutral-400"/><p className="text-[10px] leading-5 text-neutral-500">When Supabase is configured, the PDF is stored in a private bucket for your account. The server also validates the document independently of this browser.</p></div>
    </section>

    <section className="panel p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between"><div><h2 className="text-[13px] font-semibold text-neutral-200">Extraction status</h2><p className="mt-1 text-[11px] text-neutral-500">Server-side PDF text extraction</p></div><span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold ${state === "complete" && extracted?.status === "complete" ? "border-emerald-400/15 bg-emerald-400/[.08] text-emerald-300" : state === "complete" && extracted?.status === "no_text" ? "border-white/[.09] bg-white/[.035] text-neutral-300" : state === "complete" ? "border-amber-400/15 bg-amber-400/[.08] text-amber-200" : "border-white/[.07] bg-white/[.025] text-neutral-500"}`}>{state === "complete" ? extracted?.status === "ocr_required" ? "OCR required" : extracted?.status === "no_text" ? "No text found" : "Text extracted" : state === "uploading" ? "Uploading" : state === "extracting" ? "Extracting" : state === "error" ? "Failed" : state === "ready" ? "Ready" : "Waiting"}</span></div>
      {result ? <>
        <p className={`rounded-lg border p-3 text-[11px] leading-5 ${extracted?.status === "ocr_required" ? "border-amber-300/15 bg-amber-300/[.04] text-amber-100/80" : extracted?.status === "no_text" ? "border-white/[.07] bg-white/[.025] text-neutral-400" : "border-emerald-300/10 bg-emerald-300/[.035] text-neutral-300"}`}>{extracted?.message}</p>
        <div className="mt-3 grid grid-cols-2 gap-2"><div className="rounded-lg border border-white/[.05] bg-white/[.015] p-3"><span className="text-[10px] text-neutral-500">Document</span><p className="mt-1 truncate text-[11px] font-medium text-neutral-200" title={result.document.name}>{result.document.name}</p></div><div className="rounded-lg border border-white/[.05] bg-white/[.015] p-3"><span className="text-[10px] text-neutral-500">Pages</span><p className="mt-1 text-[11px] font-medium text-neutral-200">{extracted?.totalPages}</p></div><div className="rounded-lg border border-white/[.05] bg-white/[.015] p-3"><span className="text-[10px] text-neutral-500">Extracted characters</span><p className="mt-1 text-[11px] font-medium text-neutral-200">{extracted?.characterCount.toLocaleString()}</p></div><div className="rounded-lg border border-white/[.05] bg-white/[.015] p-3"><span className="text-[10px] text-neutral-500">Metadata</span><p className="mt-1 text-[11px] font-medium text-neutral-200">{Object.values(extracted?.metadata ?? {}).filter(Boolean).length ? "Available" : "Not provided"}</p></div></div>
        {Object.entries(extracted?.metadata ?? {}).some(([, value]) => value) && <div className="mt-3 rounded-lg border border-white/[.05] p-3"><p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">Document metadata</p><dl className="grid grid-cols-2 gap-x-3 gap-y-2">{Object.entries(extracted?.metadata ?? {}).filter(([, value]) => value).map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-[10px] capitalize text-neutral-600">{label.replace(/([A-Z])/g, " $1")}</dt><dd className="mt-0.5 truncate text-[10px] text-neutral-300" title={value}>{value}</dd></div>)}</dl></div>}
      </> : <div className="flex min-h-[245px] flex-col items-center justify-center rounded-xl border border-dashed border-white/[.08] px-5 text-center"><span className="grid h-10 w-10 place-items-center rounded-xl bg-neutral-400/[.07] text-neutral-300/70"><FileText size={18}/></span><p className="mt-3 text-[11px] font-medium text-neutral-300">Your extraction preview appears here</p><p className="mt-1.5 max-w-xs text-[10px] leading-4 text-neutral-500">Upload a PDF to retrieve its selectable text, page references, and available document metadata.</p></div>}
    </section>

    {result && <section className="panel xl:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[.06] p-5"><div><h2 className="text-[13px] font-semibold text-neutral-200">Page-by-page text preview</h2><p className="mt-1 text-[11px] text-neutral-500">{visiblePages.length} of {pages.length} pages{normalizedQuery ? ` · ${matchCount} match${matchCount === 1 ? "" : "es"}` : ""}</p></div><label className="flex h-9 w-full items-center gap-2 rounded-lg border border-white/[.08] bg-white/[.02] px-3 sm:w-72"><Search size={13} className="text-neutral-500"/><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search extracted text..." aria-label="Search extracted text" className="min-w-0 flex-1 bg-transparent text-[11px] text-neutral-200 outline-none placeholder:text-neutral-600"/>{query && <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="text-neutral-500 hover:text-neutral-200"><X size={13}/></button>}</label></div>
      <div className="max-h-[620px] space-y-3 overflow-y-auto p-4 sm:p-5">{visiblePages.length ? visiblePages.map(page => <article key={page.pageNumber} className="overflow-hidden rounded-xl border border-white/[.06] bg-white/[.015]"><header className="flex items-center justify-between border-b border-white/[.05] bg-white/[.015] px-4 py-2.5"><span className="flex items-center gap-2 text-[11px] font-semibold text-neutral-300"><FileText size={12} className="text-neutral-300"/>{page.reference}</span><span className="text-[10px] text-neutral-600">{page.text.length.toLocaleString()} characters{page.links.length ? ` · ${page.links.length} links` : ""}</span></header><div className="max-h-64 overflow-auto whitespace-pre-wrap break-words px-4 py-3 font-mono text-[10px] leading-5 text-neutral-400">{page.text ? <HighlightedText text={page.text} query={query}/> : <span className="italic text-neutral-600">No selectable text found on this page.</span>}</div></article>) : <div className="py-10 text-center text-[11px] text-neutral-500">No pages contain “{query}”.</div>}</div>
    </section>}

    {result && <TenderAnalysisPanel result={result}/>}
  </div>;
}
