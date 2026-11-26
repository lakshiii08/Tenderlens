import Link from "next/link";
import { ArrowUpRight, ChevronRight } from "lucide-react";

export function PageTitle({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) {
  return <div className="mb-7 flex flex-wrap items-end justify-between gap-4"><div><p className="eyebrow">{eyebrow}</p><h1 className="mt-2 text-[27px] font-semibold tracking-[-.04em] text-slate-100 sm:text-[32px]">{title}</h1><p className="mt-2 max-w-2xl text-[13px] leading-6 text-slate-400">{description}</p></div>{action}</div>;
}

export function ButtonLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="inline-flex h-10 items-center gap-2 rounded-lg bg-indigo-500 px-4 text-xs font-semibold text-white shadow-lg shadow-indigo-950/30 transition hover:bg-indigo-400">{children}<ArrowUpRight size={14} /></Link>;
}

export function SectionHeading({ title, detail, href }: { title: string; detail?: string; href?: string }) {
  return <div className="mb-4 flex items-center justify-between"><div><h2 className="text-[13px] font-semibold text-slate-200">{title}</h2>{detail && <p className="mt-1 text-[10px] text-slate-500">{detail}</p>}</div>{href && <Link href={href} className="flex items-center gap-1 text-[10px] font-medium text-indigo-300 hover:text-indigo-200">View all <ChevronRight size={13} /></Link>}</div>;
}

export function StatusPill({ status }: { status: string }) {
  const cls = status === "Eligible" || status === "Low risk" ? "border-emerald-400/15 bg-emerald-400/[.08] text-emerald-300" : status === "Not eligible" || status === "High risk" ? "border-rose-400/15 bg-rose-400/[.08] text-rose-300" : "border-amber-400/15 bg-amber-400/[.08] text-amber-200";
  return <span className={`inline-flex rounded-full border px-2.5 py-1 text-[9px] font-semibold ${cls}`}>{status}</span>;
}

export function EmptyState({ title, body, href, action }: { title: string; body: string; href: string; action: string }) {
  return <div className="panel flex min-h-64 flex-col items-center justify-center px-6 py-10 text-center"><span className="grid h-11 w-11 place-items-center rounded-xl border border-indigo-300/15 bg-indigo-400/[.07] text-indigo-300"><ArrowUpRight size={18} /></span><h2 className="mt-4 text-sm font-semibold text-slate-200">{title}</h2><p className="mt-2 max-w-sm text-xs leading-5 text-slate-500">{body}</p><Link href={href} className="mt-5 rounded-lg border border-white/10 bg-white/[.04] px-3.5 py-2 text-[11px] font-medium text-slate-200 transition hover:bg-white/[.08]">{action}</Link></div>;
}
