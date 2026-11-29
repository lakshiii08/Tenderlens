"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertCircle, Building2, KeyRound, MailCheck, Settings2, ShieldCheck } from "lucide-react";
import { PageTitle } from "@/components/ui";
import { loadCompanyProfile } from "@/lib/company-storage";
import { createClient } from "@/lib/supabase/client";
import { hasSupabaseConfig } from "@/lib/supabase/config";

export function SettingsPage() {
  const [email, setEmail] = useState("");
  const [verified, setVerified] = useState(false);
  const [company, setCompany] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    void loadCompanyProfile().then(profile => setCompany(profile?.basic.legalName ?? "")).catch(() => setError("Company profile information could not be loaded."));
    if (!hasSupabaseConfig()) return;
    void createClient().auth.getUser().then(({ data, error: authError }) => {
      if (authError || !data.user) { setError("Your account session could not be verified. Sign in again."); return; }
      setEmail(data.user.email ?? ""); setVerified(Boolean(data.user.email_confirmed_at));
    }).catch(() => setError("Your account session could not be verified. Sign in again."));
  }, []);
  return <>
    <PageTitle eyebrow="Account" title="Settings" description="Review your signed-in account and company workspace."/>
    {error && <p role="alert" className="mb-5 flex items-center gap-2 rounded-lg border border-amber-300/15 bg-amber-300/[.04] p-3 text-xs text-amber-100"><AlertCircle size={14}/>{error}</p>}
    <div className="grid gap-5 xl:grid-cols-2">
      <section className="panel p-5 sm:p-6"><div className="mb-4 flex items-center gap-2"><ShieldCheck size={15} className="text-neutral-300"/><h2 className="text-[12px] font-semibold text-neutral-200">Account security</h2></div><div className="flex items-center gap-3 rounded-lg border border-white/[.06] p-3"><MailCheck size={16} className="text-neutral-400"/><span className="min-w-0 flex-1"><b className="block text-[11px] font-medium text-neutral-200">Email address</b><small className="mt-1 block truncate text-[10px] text-neutral-500">{hasSupabaseConfig() ? email || "Loading account…" : "Supabase account not configured"}</small></span>{hasSupabaseConfig() && <span className={`rounded-md border px-2 py-1 text-[10px] ${verified ? "border-emerald-300/15 bg-emerald-300/[.05] text-emerald-200" : "border-amber-300/15 bg-amber-300/[.05] text-amber-100"}`}>{verified ? "Verified" : "Unverified"}</span>}</div><Link href="/forgot-password" className="mt-3 inline-flex items-center gap-2 rounded-lg border border-white/[.07] px-3 py-2 text-[10px] text-neutral-300 hover:bg-white/[.04]"><KeyRound size={13}/>Request a password reset</Link><p className="mt-3 text-[10px] leading-5 text-neutral-500">Two-factor authentication and notification preferences are not available in this release.</p></section>
      <section className="panel p-5 sm:p-6"><div className="mb-4 flex items-center gap-2"><Building2 size={15} className="text-neutral-300"/><h2 className="text-[12px] font-semibold text-neutral-200">Company workspace</h2></div><label className="block text-[10px] text-neutral-500" htmlFor="workspace-company">Company name</label><input id="workspace-company" readOnly value={company || "No company profile saved"} className="mt-1.5 h-10 w-full rounded-lg border border-white/[.07] bg-white/[.025] px-3 text-[11px] text-neutral-300 outline-none"/><Link href="/company" className="mt-3 inline-flex items-center gap-2 rounded-lg border border-white/[.07] px-3 py-2 text-[10px] text-neutral-300 hover:bg-white/[.04]"><Settings2 size={13}/>Edit company profile</Link></section>
    </div>
  </>;
}
