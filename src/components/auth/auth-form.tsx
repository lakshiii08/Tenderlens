"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useState } from "react";
import { ArrowRight, LoaderCircle, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Mode = "login" | "register" | "forgot" | "reset";
const labels: Record<Mode, { title: string; description: string; action: string }> = {
  login: { title: "Welcome back", description: "Sign in to your TenderLens workspace.", action: "Sign in" },
  register: { title: "Create your workspace", description: "Start managing tender intelligence securely.", action: "Create account" },
  forgot: { title: "Reset your password", description: "We’ll email you a secure password reset link.", action: "Send reset link" },
  reset: { title: "Choose a new password", description: "Set a new password for your account.", action: "Update password" },
};

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const search = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setMessage(""); setError("");
    const values = new FormData(event.currentTarget);
    const email = String(values.get("email") ?? "").trim();
    const password = String(values.get("password") ?? "");
    try {
      const supabase = createClient();
      if (mode === "login") {
        const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
        if (authError) throw authError;
        const next = search.get("next");
        router.replace(next?.startsWith("/") && !next.startsWith("//") ? next : "/dashboard"); router.refresh();
      } else if (mode === "register") {
        const fullName = String(values.get("full_name") ?? "").trim();
        const { data, error: authError } = await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName }, emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard` } });
        if (authError) throw authError;
        setMessage(data.session ? "Your account is ready." : "Check your email to verify your account, then sign in.");
      } else if (mode === "forgot") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/auth/callback?next=/reset-password` });
        if (authError) throw authError;
        setMessage("If an account exists for that address, a password reset link is on its way.");
      } else {
        const { error: authError } = await supabase.auth.updateUser({ password });
        if (authError) throw authError;
        setMessage("Password updated. You can now sign in.");
        router.replace("/dashboard"); router.refresh();
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "We could not complete that request. Please try again."); }
    finally { setBusy(false); }
  }
  const configMissing = !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const showEmail = mode !== "reset";
  return <main className="grid min-h-screen place-items-center bg-[#090909] px-5 py-12 text-neutral-100"><div className="w-full max-w-md">
    <Link href="/" className="mb-8 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl border border-neutral-300/20 bg-neutral-400/10 text-neutral-200"><ShieldCheck size={19}/></span><span className="text-sm font-semibold tracking-wide">Tender<span className="text-neutral-300">Lens</span></span></Link>
    <section className="rounded-2xl border border-white/[.08] bg-[#141414] p-6 shadow-2xl sm:p-8"><h1 className="text-xl font-semibold">{labels[mode].title}</h1><p className="mt-2 text-sm text-neutral-400">{labels[mode].description}</p>
      {configMissing && <p className="mt-5 rounded-lg border border-amber-300/15 bg-amber-300/[.05] p-3 text-xs leading-5 text-amber-100/80">Supabase is not configured. Add the project URL and publishable key to <code>.env.local</code> to enable accounts.</p>}
      <form onSubmit={submit} className="mt-6 space-y-4">
        {mode === "register" && <label className="block text-xs text-neutral-400">Full name<input required name="full_name" autoComplete="name" maxLength={120} className="mt-1.5 h-11 w-full rounded-lg border border-white/10 bg-white/[.025] px-3 text-sm text-neutral-100 outline-none focus:border-neutral-300/40"/></label>}
        {showEmail && <label className="block text-xs text-neutral-400">Email address<input required name="email" type="email" autoComplete="email" maxLength={254} className="mt-1.5 h-11 w-full rounded-lg border border-white/10 bg-white/[.025] px-3 text-sm text-neutral-100 outline-none focus:border-neutral-300/40"/></label>}
        {(mode === "login" || mode === "register" || mode === "reset") && <label className="block text-xs text-neutral-400">{mode === "reset" ? "New password" : "Password"}<input required name="password" type="password" minLength={8} autoComplete={mode === "login" ? "current-password" : "new-password"} className="mt-1.5 h-11 w-full rounded-lg border border-white/10 bg-white/[.025] px-3 text-sm text-neutral-100 outline-none focus:border-neutral-300/40"/></label>}
        {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}{message && <p role="status" className="text-xs leading-5 text-emerald-200">{message}</p>}
        <button disabled={busy || configMissing} className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-white text-sm font-semibold text-black hover:bg-neutral-200 disabled:cursor-not-allowed disabled:opacity-50">{busy ? <LoaderCircle size={16} className="animate-spin"/> : <>{labels[mode].action}<ArrowRight size={15}/></>}</button>
      </form>
      <div className="mt-5 flex flex-wrap justify-between gap-3 text-xs text-neutral-500">{mode === "login" && <><Link className="hover:text-neutral-200" href="/forgot-password">Forgot password?</Link><Link className="hover:text-neutral-200" href="/register">Create an account</Link></>}{mode === "register" && <Link href="/login" className="hover:text-neutral-200">Already registered? Sign in</Link>}{(mode === "forgot" || mode === "reset") && <Link href="/login" className="hover:text-neutral-200">Back to sign in</Link>}</div>
    </section><p className="mt-5 text-center text-[11px] leading-5 text-neutral-600">Tender records and confidential files are protected by per-user database and storage policies.</p>
  </div></main>;
}
