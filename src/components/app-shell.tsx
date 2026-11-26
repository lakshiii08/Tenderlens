"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, BadgeCheck, Building2, ChevronDown, FileBarChart, Files, LayoutDashboard, Menu, ScanSearch, Search, Settings2, ShieldAlert, X } from "lucide-react";
import { navGroups } from "@/lib/data";

const icons = { layout: LayoutDashboard, scan: ScanSearch, check: BadgeCheck, shield: ShieldAlert, file: Files, report: FileBarChart, building: Building2, settings: Settings2 };
const allNavItems = navGroups.reduce<Array<{ label: string; href: string; icon: string }>>((items, group) => {
  items.push(...group.items.map(item => ({ ...item })));
  return items;
}, []);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  return <div className="min-h-screen">
    <aside className={`fixed inset-y-0 left-0 z-40 flex w-[252px] flex-col border-r border-white/[.07] bg-[#0d1018] px-4 transition-transform duration-300 lg:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}>
      <div className="flex h-[76px] items-center justify-between px-2">
        <Link href="/dashboard" className="flex items-center gap-3" onClick={() => setMobileOpen(false)}>
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-indigo-400 to-violet-600 shadow-lg shadow-violet-950/40"><ScanSearch size={19} className="text-white" /></span>
          <span><span className="block text-[16px] font-semibold tracking-[-.03em]">Tender<span className="text-indigo-300">Lens</span></span><span className="mt-0.5 block text-[9px] font-bold uppercase tracking-[.19em] text-slate-500">Bid intelligence</span></span>
        </Link>
        <button className="rounded-lg p-2 text-slate-500 hover:bg-white/5 lg:hidden" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X size={18} /></button>
      </div>
      <div className="mx-2 mb-5 rounded-xl border border-white/[.07] bg-white/[.025] p-3">
        <div className="flex items-center gap-2"><span className="grid h-7 w-7 place-items-center rounded-lg bg-indigo-500/15 text-indigo-300"><Building2 size={14} /></span><span className="min-w-0 flex-1"><span className="block truncate text-xs font-medium text-slate-200">Apex Infrastructure</span><span className="block text-[10px] text-slate-500">Enterprise workspace</span></span><ChevronDown size={14} className="text-slate-500" /></div>
      </div>
      <nav className="scrollbar-hide flex-1 space-y-6 overflow-y-auto px-1">
        {navGroups.map(group => <section key={group.label}><p className="mb-2 px-3 text-[9px] font-bold uppercase tracking-[.17em] text-slate-600">{group.label}</p><div className="space-y-1">{group.items.map(item => {
          const Icon = icons[item.icon]; const active = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href));
          return <Link key={item.href} href={item.href} onClick={() => setMobileOpen(false)} className={`group flex h-10 items-center gap-3 rounded-lg px-3 text-[12px] font-medium transition ${active ? "bg-indigo-500/12 text-indigo-200 ring-1 ring-inset ring-indigo-400/15" : "text-slate-400 hover:bg-white/[.04] hover:text-slate-200"}`}><Icon size={16} className={active ? "text-indigo-300" : "text-slate-500 group-hover:text-slate-300"} />{item.label}{item.href === "/analyzer" && <span className="ml-auto rounded bg-indigo-400/15 px-1.5 py-0.5 text-[9px] font-semibold text-indigo-200">NEW</span>}</Link>;
        })}</div></section>)}
      </nav>
      <div className="mb-3 rounded-xl border border-indigo-400/10 bg-gradient-to-br from-indigo-500/[.08] to-violet-600/[.04] p-3.5"><div className="mb-1 flex items-center gap-2 text-indigo-200"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400"/><span className="text-[10px] font-semibold">Screening workspace</span></div><p className="text-[10px] leading-4 text-slate-500">Review tender documents and manage your bid pipeline in one place.</p><div className="mt-3 h-1 overflow-hidden rounded-full bg-white/[.07]"><div className="h-full w-[68%] rounded-full bg-gradient-to-r from-indigo-400 to-violet-400"/></div><p className="mt-1.5 text-[9px] text-slate-600">68% of monthly review capacity</p></div>
      <div className="flex items-center gap-2 border-t border-white/[.06] px-2 py-4"><div className="grid h-8 w-8 place-items-center rounded-full bg-gradient-to-br from-slate-600 to-slate-800 text-[10px] font-bold text-slate-200">AS</div><span className="min-w-0 flex-1"><span className="block text-xs font-medium text-slate-200">Arjun Shah</span><span className="block text-[10px] text-slate-500">Workspace admin</span></span><Settings2 size={15} className="text-slate-500" /></div>
    </aside>
    {mobileOpen && <button className="fixed inset-0 z-30 bg-black/60 lg:hidden" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
    <div className="min-h-screen lg:pl-[252px]">
      <header className="sticky top-0 z-20 flex h-[64px] items-center justify-between border-b border-white/[.06] bg-[#090b12]/85 px-5 backdrop-blur-xl sm:px-8">
        <div className="flex items-center gap-3"><button className="rounded-lg p-2 text-slate-400 hover:bg-white/5 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={19} /></button><div className="hidden items-center gap-2 text-[11px] text-slate-500 sm:flex">Workspace <span className="text-slate-700">/</span> <span className="text-slate-300">{allNavItems.find(i => pathname === i.href || (i.href !== "/dashboard" && pathname.startsWith(i.href)))?.label ?? "Dashboard"}</span></div></div>
        <div className="flex items-center gap-2 sm:gap-4"><button className="hidden h-9 w-56 items-center gap-2 rounded-lg border border-white/[.08] bg-white/[.025] px-3 text-left text-[11px] text-slate-500 md:flex"><Search size={14} />Search tenders, documents...<kbd className="ml-auto rounded border border-white/10 px-1 py-0.5 text-[9px]">⌘ K</kbd></button><button aria-label="Notifications" className="relative rounded-lg p-2 text-slate-400 hover:bg-white/[.05]"><Bell size={17} /><i className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-indigo-400 ring-2 ring-[#090b12]" /></button><div className="hidden h-6 border-l border-white/10 sm:block"/><span className="grid h-8 w-8 place-items-center rounded-full border border-indigo-300/20 bg-indigo-400/10 text-[10px] font-semibold text-indigo-200">AS</span></div>
      </header>
      <main className="mx-auto max-w-[1500px] px-5 py-7 sm:px-8 sm:py-9">{children}</main>
    </div>
  </div>;
}
