"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, Check, FileText, LoaderCircle, Save, Trash2, UploadCloud } from "lucide-react";
import { loadCompanyProfile, saveCompanyProfile } from "@/lib/company-storage";
import { emptyCompanyProfile, type CompanyProfile, type ProfileDocument } from "@/types/company";
import { MAX_PDF_BYTES } from "@/lib/pdf-constants";
import { deletePrivateFile } from "@/lib/supabase/files";

const attachmentFields = [
  ["company.registrationCertificates", "Registration certificate"], ["company.gstCertificates", "GST certificate"], ["company.pan", "PAN"],
  ["financial.minimumAnnualTurnover", "Turnover statements"], ["financial.netWorthRequirements", "Net worth evidence"],
  ["eligibility.financialStatements", "Audited financial statements"], ["eligibility.workCompletionCertificates", "Work completion certificates"],
  ["eligibility.experienceDocuments", "Experience / government projects"], ["eligibility.requiredCertifications", "Certifications"],
  ["eligibility.technicalDocuments", "Technical documents"], ["technical.equipmentRequirements", "Equipment evidence"],
  ["technical.technicalStandards", "Technical standards"], ["eligibility.financialQualifications", "Financial qualifications"],
  ["general", "Other supporting evidence"],
];

function TextField({ label, value, onChange, multiline = false, type = "text", hint }: { label: string; value: string; onChange: (value: string) => void; multiline?: boolean; type?: string; hint?: string }) {
  const className = "w-full rounded-lg border border-white/[.08] bg-white/[.025] px-3 py-2.5 text-[11px] text-neutral-200 outline-none transition placeholder:text-neutral-600 focus:border-neutral-300/40";
  return <label className="block"><span className="mb-1.5 block text-[10px] font-medium text-neutral-400">{label}</span>{multiline ? <textarea value={value} onChange={event => onChange(event.target.value)} rows={3} className={`${className} resize-y leading-5`} /> : <input type={type} value={value} onChange={event => onChange(event.target.value)} className={`${className} h-10`} />}{hint && <small className="mt-1 block text-[10px] leading-4 text-neutral-600">{hint}</small>}</label>;
}

function FieldSection({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return <section className="panel p-5 sm:p-6"><div className="mb-4"><h2 className="text-[12px] font-semibold text-neutral-200">{title}</h2>{description && <p className="mt-1 text-[10px] leading-4 text-neutral-500">{description}</p>}</div><div className="grid gap-4 sm:grid-cols-2">{children}</div></section>;
}

interface ExtractionResponse {
  ok: true;
  document: { name: string; size: number };
  extraction: { status: "complete" | "ocr_required" | "no_text"; pages: Array<{ pageNumber: number; reference: string; text: string }> };
  storagePath?: string;
}

export function CompanyProfileWorkspace() {
  const [profile, setProfile] = useState<CompanyProfile>(emptyCompanyProfile());
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [message, setMessage] = useState("");
  const [uploading, setUploading] = useState(false);
  const [attachmentField, setAttachmentField] = useState(attachmentFields[0][0]);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadCompanyProfile().then(result => { if (result) setProfile(result); }).catch(() => setMessage("Local profile storage is unavailable in this browser.")).finally(() => setLoaded(true));
  }, []);

  function update<K extends "basic" | "financial" | "experience" | "certifications" | "capabilities">(section: K, key: keyof CompanyProfile[K] & string, value: string) {
    setProfile(current => ({ ...current, [section]: { ...current[section], [key]: value } } as CompanyProfile));
    setSaved(false);
  }

  function updateTurnover(index: number, field: "year" | "amount", value: string) {
    setProfile(current => ({ ...current, financial: { ...current.financial, turnover: current.financial.turnover.map((entry, row) => row === index ? { ...entry, [field]: value } : entry) } }));
    setSaved(false);
  }

  async function save() {
    setSaving(true);
    setMessage("");
    try {
      const next = { ...profile, updatedAt: new Date().toISOString() };
      await saveCompanyProfile(next);
      setProfile(next);
      setSaved(true);
    } catch {
      setMessage("Could not save this profile. Check your connection and account session, then retry.");
    } finally { setSaving(false); }
  }

  async function uploadDocument(file?: File) {
    if (!file) return;
    setMessage("");
    if (!file.name.toLowerCase().endsWith(".pdf") || (file.type && file.type !== "application/pdf")) { setMessage("Supporting files must be PDFs."); return; }
    if (!file.size || file.size > MAX_PDF_BYTES) { setMessage("Choose a non-empty PDF no larger than 19 MiB."); return; }
    setUploading(true);
    try {
      const form = new FormData();
      form.append("file", file, file.name);
      const response = await fetch("/api/analyze", { method: "POST", headers: { "x-tenderlens-document-kind": "company" }, body: form });
      const payload = await response.json() as ({ ok: true } & ExtractionResponse) | { ok: false; error?: { message?: string } };
      if (!response.ok || !payload.ok) {
        const failure = payload as { ok: false; error?: { message?: string } };
        throw new Error(failure.error?.message ?? "The supporting PDF could not be read.");
      }
      const extracted = payload.extraction;
      const document: ProfileDocument = {
        id: crypto.randomUUID(), name: payload.document.name, size: file.size, field: attachmentField,
        uploadedAt: new Date().toISOString(), status: extracted.status,
        storagePath: payload.storagePath,
        pages: extracted.pages.map(page => ({ pageNumber: page.pageNumber, reference: page.reference, text: page.text.slice(0, 120_000) })),
      };
      setProfile(current => ({ ...current, documents: [...current.documents, document] }));
      setSaved(false);
      setMessage(extracted.status === "complete" ? "Supporting document text extracted. Save the profile to keep it in this browser." : "Document added, but selectable text is unavailable. OCR has not been performed.");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "The supporting PDF could not be read.");
    } finally { setUploading(false); if (inputRef.current) inputRef.current.value = ""; }
  }

  async function removeDocument(id: string) {
    const document = profile.documents.find(item => item.id === id);
    if (document?.storagePath) {
      try { await deletePrivateFile("company-documents", document.storagePath); }
      catch { setMessage("The document could not be deleted from private storage. Try again while signed in."); return; }
    }
    setProfile(current => ({ ...current, documents: current.documents.filter(document => document.id !== id) }));
    setSaved(false);
  }

  const basic = profile.basic;
  const financial = profile.financial;
  const experience = profile.experience;
  const certifications = profile.certifications;
  const capabilities = profile.capabilities;

  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-300/10 bg-neutral-300/[.035] p-4"><div><p className="text-[11px] font-medium text-neutral-200">Company profile and evidence</p><p className="mt-1 max-w-2xl text-[10px] leading-4 text-neutral-500">{profile.documents.some(document => document.storagePath) ? "PDF files are in private company storage. Extracted text and profile details are saved to your account when you save the profile." : "Save profile details and extracted evidence to your account. In local demonstration mode, records stay in this browser."}</p></div><button type="button" onClick={save} disabled={!loaded || saving} className="inline-flex h-9 items-center gap-2 rounded-lg bg-white px-3.5 text-[11px] font-semibold text-black transition hover:bg-neutral-200 disabled:opacity-50">{saving ? <LoaderCircle size={13} className="animate-spin"/> : saved ? <Check size={13}/> : <Save size={13}/>} {saving ? "Saving…" : saved ? "Saved" : "Save profile"}</button></div>
    {message && <div role="status" className="flex items-start gap-2 rounded-lg border border-amber-300/15 bg-amber-300/[.04] p-3 text-[10px] leading-5 text-amber-100"><AlertCircle size={14} className="mt-0.5 shrink-0"/>{message}</div>}

    <FieldSection title="Basic information" description="Registered legal identity and business classification.">
      <TextField label="Company legal name" value={basic.legalName} onChange={value => update("basic", "legalName", value)}/><TextField label="Registration number" value={basic.registrationNumber} onChange={value => update("basic", "registrationNumber", value)}/>
      <TextField label="Company type" value={basic.companyType} onChange={value => update("basic", "companyType", value)} hint="For example: Private Limited, LLP, Partnership"/><TextField label="Incorporation date" type="date" value={basic.incorporationDate} onChange={value => update("basic", "incorporationDate", value)}/>
      <TextField label="GSTIN" value={basic.gstin} onChange={value => update("basic", "gstin", value)}/><TextField label="PAN" value={basic.pan} onChange={value => update("basic", "pan", value)}/>
      <TextField label="Registered address" multiline value={basic.registeredAddress} onChange={value => update("basic", "registeredAddress", value)}/><TextField label="Industry" value={basic.industry} onChange={value => update("basic", "industry", value)}/>
    </FieldSection>

    <FieldSection title="Financial information" description="Enter reported figures exactly as shown in financial records. Amounts are not inferred or generated.">
      <div className="sm:col-span-2"><p className="mb-2 text-[10px] font-medium text-neutral-400">Annual turnover (INR) · last three financial years</p><div className="grid gap-2 sm:grid-cols-3">{financial.turnover.map((row, index) => <div key={index} className="grid grid-cols-2 gap-2"><TextField label={`Financial year ${index + 1}`} value={row.year} onChange={value => updateTurnover(index, "year", value)}/><TextField label="Turnover" value={row.amount} onChange={value => updateTurnover(index, "amount", value)} hint="e.g. 25000000"/></div>)}</div></div>
      <TextField label="Net worth (INR)" value={financial.netWorth} onChange={value => update("financial", "netWorth", value)}/><TextField label="Available working capital (INR)" value={financial.workingCapital} onChange={value => update("financial", "workingCapital", value)}/>
      <div className="sm:col-span-2"><TextField label="Financial statements / notes" multiline value={financial.financialStatements} onChange={value => update("financial", "financialStatements", value)} hint="Use the supporting document upload below to attach audited statements."/></div>
    </FieldSection>

    <FieldSection title="Experience" description="Company tenure, project track record, and evidence of completed work.">
      <TextField label="Years of operation" value={experience.yearsOfOperation} onChange={value => update("experience", "yearsOfOperation", value)}/><TextField label="Completed projects" value={experience.completedProjects} onChange={value => update("experience", "completedProjects", value)}/>
      <TextField label="Ongoing projects" value={experience.ongoingProjects} onChange={value => update("experience", "ongoingProjects", value)}/><TextField label="Government project experience" multiline value={experience.governmentExperience} onChange={value => update("experience", "governmentExperience", value)}/>
      <div className="sm:col-span-2"><TextField label="Project completion certificates / project references" multiline value={experience.completionCertificates} onChange={value => update("experience", "completionCertificates", value)}/></div>
    </FieldSection>

    <FieldSection title="Certifications" description="List current registrations and qualifications. Attach their evidence below.">
      <TextField label="ISO certifications" multiline value={certifications.iso} onChange={value => update("certifications", "iso", value)}/><TextField label="MSME registration" value={certifications.msme} onChange={value => update("certifications", "msme", value)}/>
      <TextField label="Startup recognition" value={certifications.startup} onChange={value => update("certifications", "startup", value)}/><TextField label="Industry-specific certifications" multiline value={certifications.industrySpecific} onChange={value => update("certifications", "industrySpecific", value)}/>
      <div className="sm:col-span-2"><TextField label="Other qualifications" multiline value={certifications.other} onChange={value => update("certifications", "other", value)}/></div>
    </FieldSection>

    <FieldSection title="Technical capabilities" description="Resources available to deliver tender work.">
      <TextField label="Technical staff" multiline value={capabilities.technicalStaff} onChange={value => update("capabilities", "technicalStaff", value)}/><TextField label="Available equipment" multiline value={capabilities.equipment} onChange={value => update("capabilities", "equipment", value)}/>
      <TextField label="Infrastructure" multiline value={capabilities.infrastructure} onChange={value => update("capabilities", "infrastructure", value)}/><TextField label="Technical expertise" multiline value={capabilities.expertise} onChange={value => update("capabilities", "expertise", value)}/>
    </FieldSection>

    <section className="panel p-5 sm:p-6"><div className="mb-4"><h2 className="text-[12px] font-semibold text-neutral-200">Supporting document management</h2><p className="mt-1 text-[10px] leading-4 text-neutral-500">Associate PDF evidence with a profile field. When Supabase is configured, uploaded files are retained in private company storage and extracted text is saved with your profile.</p></div>
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]"><label className="block"><span className="mb-1.5 block text-[10px] font-medium text-neutral-400">Associate document with</span><select value={attachmentField} onChange={event => setAttachmentField(event.target.value)} className="h-10 w-full rounded-lg border border-white/[.08] bg-[#101010] px-3 text-[11px] text-neutral-200 outline-none">{attachmentFields.map(([value, title]) => <option key={value} value={value}>{title}</option>)}</select></label><div className="flex items-end"><input ref={inputRef} type="file" accept="application/pdf,.pdf" className="hidden" onChange={event => void uploadDocument(event.currentTarget.files?.[0])}/><button type="button" onClick={() => inputRef.current?.click()} disabled={uploading} className="inline-flex h-10 items-center gap-2 rounded-lg border border-white/[.09] bg-white/[.03] px-4 text-[11px] font-medium text-neutral-200 transition hover:bg-white/[.07] disabled:opacity-50">{uploading ? <LoaderCircle size={13} className="animate-spin"/> : <UploadCloud size={13}/>} {uploading ? "Extracting…" : "Upload PDF"}</button></div></div>
      <div className="mt-4 space-y-2">{profile.documents.length ? profile.documents.map(document => <div key={document.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-white/[.06] p-3"><span className="grid h-8 w-8 place-items-center rounded-lg bg-neutral-400/[.08] text-neutral-300"><FileText size={14}/></span><div className="min-w-0 flex-1"><b className="block truncate text-[11px] text-neutral-200">{document.name}</b><span className="mt-1 block text-[10px] text-neutral-500">{attachmentFields.find(([value]) => value === document.field)?.[1] ?? document.field} · {document.pages.length} pages · {document.status === "complete" ? "Text extracted" : "OCR may be required"}</span></div><button type="button" onClick={() => removeDocument(document.id)} aria-label={`Remove ${document.name}`} className="rounded p-1.5 text-neutral-500 hover:bg-rose-400/10 hover:text-rose-300"><Trash2 size={13}/></button></div>) : <div className="rounded-lg border border-dashed border-white/[.08] px-4 py-7 text-center text-[10px] text-neutral-500">No supporting documents attached yet.</div>}</div>
    </section>
    <div className="flex justify-end"><button type="button" onClick={save} disabled={!loaded || saving} className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-[11px] font-semibold text-black transition hover:bg-neutral-200 disabled:opacity-50">{saving ? <LoaderCircle size={13} className="animate-spin"/> : saved ? <Check size={13}/> : <Save size={13}/>} {saved ? "Profile saved" : "Save company profile"}</button></div>
  </div>;
}
