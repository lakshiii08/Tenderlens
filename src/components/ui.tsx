import Link from "next/link";
import { ArrowUpRight, ChevronRight } from "lucide-react";

export function PageTitle({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-neutral-800 pb-5"><div><p className="eyebrow">{eyebrow}</p><h1 className="mt-1.5 text-[24px] font-semibold tracking-[-.035em] text-neutral-100 sm:text-[27px]">{title}</h1><p className="mt-1.5 max-w-2xl text-[12px] leading-5 text-neutral-400">{description}</p></div>{action}</div>;
}

export function ButtonLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="primary-action inline-flex h-10 items-center gap-2 rounded-md bg-white px-4 text-xs font-semibold text-black transition hover:bg-neutral-200 focus-visible:outline-black">{children}<ArrowUpRight size={14} /></Link>;
}

export function SectionHeading({ title, detail, href }: { title: string; detail?: string; href?: string }) {
  return <div className="mb-4 flex items-center justify-between gap-3"><div><h2 className="text-[13px] font-semibold text-neutral-100">{title}</h2>{detail && <p className="mt-1 text-[11px] text-neutral-500">{detail}</p>}</div>{href && <Link href={href} className="flex shrink-0 items-center gap-1 text-[11px] font-medium text-neutral-300 hover:text-white">View all <ChevronRight size={13} /></Link>}</div>;
}

export function StatusPill({ status }: { status: string }) {
  const cls = status === "Eligible" || status === "ELIGIBLE" || status === "Low risk" || status === "LOW" ? "border-emerald-400/20 bg-emerald-400/[.07] text-emerald-200" : status === "Not eligible" || status === "NOT_ELIGIBLE" || status === "High risk" || status === "HIGH" || status === "CRITICAL" ? "border-red-400/20 bg-red-400/[.07] text-red-200" : "border-amber-400/20 bg-amber-400/[.06] text-amber-100";
  return <span className={`inline-flex items-center rounded border px-2 py-1 text-[10px] font-medium ${cls}`}>{status.replaceAll("_", " ")}</span>;
}

export function EmptyState({ title, body, href, action }: { title: string; body: string; href: string; action: string }) {
  return <div className="panel flex min-h-52 flex-col items-center justify-center px-6 py-8 text-center"><span className="grid h-10 w-10 place-items-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300"><ArrowUpRight size={17} /></span><h2 className="mt-3 text-[13px] font-semibold text-neutral-100">{title}</h2><p className="mt-1.5 max-w-sm text-[11px] leading-5 text-neutral-400">{body}</p><Link href={href} className="mt-4 rounded-md border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-[11px] font-medium text-neutral-100 transition hover:bg-neutral-800">{action}</Link></div>;
}
