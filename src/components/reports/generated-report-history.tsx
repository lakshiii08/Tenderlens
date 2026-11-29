"use client";
import { useEffect, useState } from "react";
import { Download, FileText, LoaderCircle, Trash2 } from "lucide-react";
import { createPrivateDownloadUrl, deleteGeneratedReport, listGeneratedReports } from "@/lib/supabase/files";
import { hasSupabaseConfig } from "@/lib/supabase/config";

type SavedReport = Awaited<ReturnType<typeof listGeneratedReports>>[number];
export function GeneratedReportHistory() {
  const [reports, setReports] = useState<SavedReport[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (!hasSupabaseConfig()) return;
    const load = () => void listGeneratedReports().then(setReports).catch(() => setReports([]));
    load(); window.addEventListener("reports-updated", load); return () => window.removeEventListener("reports-updated", load);
  }, []);
  async function download(report: SavedReport) {
    setBusy(report.id);
    try {
      const url = await createPrivateDownloadUrl(report.bucket, report.path as string);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch { setError("The report download link could not be created."); }
    finally { setBusy(""); }
  }
  async function remove(report: SavedReport) {
    setBusy(report.id); setError("");
    try { await deleteGeneratedReport(report.id, report.path); setReports(current => current.filter(item => item.id !== report.id)); }
    catch { setError("The report could not be deleted from your account."); }
    finally { setBusy(""); }
  }
  if (!hasSupabaseConfig()) return null;
  return <section className="panel p-5"><div className="mb-3"><h2 className="text-[11px] font-semibold text-neutral-200">Generated PDF history</h2><p className="mt-1 text-[10px] text-neutral-500">Private reports saved to your account</p></div>{error && <p role="alert" className="mb-3 text-[10px] text-rose-300">{error}</p>}{reports.length ? <div className="space-y-2">{reports.slice(0, 8).map(report => <div key={report.id} className="flex items-center gap-3 rounded-lg border border-white/[.05] p-3"><FileText size={14} className="text-neutral-300"/><span className="min-w-0 flex-1"><b className="block truncate text-[10px] font-medium text-neutral-200">{report.filename}</b><small className="mt-1 block text-[10px] text-neutral-500">{report.type.replaceAll("_", " ")} · {new Date(report.createdAt).toLocaleString()}</small></span><button type="button" onClick={() => void download(report)} disabled={Boolean(busy)} className="inline-flex items-center gap-1 rounded-md border border-white/[.07] px-2.5 py-1.5 text-[10px] text-neutral-300 disabled:opacity-50">{busy === report.id ? <LoaderCircle size={11} className="animate-spin"/> : <Download size={11}/>}Download</button><button type="button" aria-label={`Delete ${report.filename}`} onClick={() => void remove(report)} disabled={Boolean(busy)} className="rounded-md p-1.5 text-neutral-500 hover:text-rose-300 disabled:opacity-50"><Trash2 size={12}/></button></div>)}</div> : <p className="text-[10px] text-neutral-500">No generated PDFs saved yet.</p>}</section>;
}
