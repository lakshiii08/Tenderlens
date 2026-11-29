"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BadgeCheck, Building2, ChevronDown, FileBarChart, Files, LayoutDashboard, Menu, ScanSearch, Settings2, ShieldAlert, X } from "lucide-react";
import { navGroups } from "@/lib/data";
import { AuthControls } from "@/components/auth/auth-controls";
import { loadCompanyProfile } from "@/lib/company-storage";

const icons = { layout: LayoutDashboard, scan: ScanSearch, check: BadgeCheck, shield: ShieldAlert, file: Files, report: FileBarChart, building: Building2, settings: Settings2 };
const authRoutes = ["/login", "/register", "/forgot-password", "/reset-password"];
type NavItem = { label: string; href: string; icon: keyof typeof icons };
const allNavItems = navGroups.reduce<NavItem[]>((items, group) => { items.push(...group.items); return items; }, []);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [companyName, setCompanyName] = useState("Company profile not set up");
  const activePage = allNavItems.find(item => pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href)));

  useEffect(() => {
    if (authRoutes.includes(pathname)) return;
    void loadCompanyProfile()
      .then(profile => setCompanyName(profile?.basic.legalName || "Company profile not set up"))
      .catch(() => setCompanyName("Company workspace"));
  }, [pathname]);

  if (authRoutes.includes(pathname)) return <>{children}</>;

  return <div className="min-h-screen">
    <aside id="primary-navigation" className={`fixed inset-y-0 left-0 z-40 flex w-[264px] flex-col border-r border-neutral-800 bg-[#050505] px-4 transition-transform duration-200 lg:translate-x-0 ${mobileOpen ? "translate-x-0" : "-translate-x-full"}`}>
      <div className="flex h-[72px] shrink-0 items-center justify-between border-b border-neutral-800/80 px-1">
        <Link href="/dashboard" className="flex items-center gap-3" aria-label="TenderLens dashboard">
          <span className="grid h-9 w-9 place-items-center rounded-lg border border-neutral-700 bg-neutral-900 text-white"><ScanSearch size={18}/></span>
          <span><span className="block text-[15px] font-semibold tracking-[-.03em]">TenderLens</span><span className="mt-0.5 block text-[10px] font-medium tracking-[.08em] text-neutral-500">PROCUREMENT INTELLIGENCE</span></span>
        </Link>
        <button type="button" className="rounded-md p-2 text-neutral-500 transition hover:bg-neutral-900 hover:text-white lg:hidden" onClick={() => setMobileOpen(false)} aria-label="Close navigation"><X size={18}/></button>
      </div>

      <Link href="/company" onClick={() => setMobileOpen(false)} className="group mx-1 my-4 flex items-center gap-3 rounded-lg border border-neutral-800 bg-neutral-900/70 p-3 transition hover:border-neutral-700 hover:bg-neutral-900" aria-label="Open company workspace">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-neutral-700 bg-neutral-800 text-neutral-300"><Building2 size={15}/></span>
        <span className="min-w-0 flex-1"><span className="block truncate text-[12px] font-medium text-neutral-100">{companyName}</span><span className="mt-1 block text-[11px] text-neutral-500">Company workspace</span></span>
        <ChevronDown size={14} className="rotate-[-90deg] text-neutral-600 transition group-hover:text-neutral-300"/>
      </Link>

      <nav className="scrollbar-hide flex-1 space-y-5 overflow-y-auto px-1 pb-4" aria-label="Main navigation">
        {navGroups.map(group => <section key={group.label}>
          <h2 className="mb-2 px-3 text-[11px] font-medium tracking-[.08em] text-neutral-500">{group.label}</h2>
          <div className="space-y-1">{group.items.map(item => {
            const Icon = icons[item.icon];
            const active = pathname === item.href || (item.href !== "/dashboard" && pathname.startsWith(item.href));
            return <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={`group relative flex min-h-10 items-center gap-3 rounded-md px-3 text-[12px] font-medium transition-colors ${active ? "bg-neutral-800 text-white" : "text-neutral-400 hover:bg-neutral-900 hover:text-neutral-100"}`}>
              {active && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-white"/>}
              <Icon size={16} className={active ? "text-white" : "text-neutral-500 group-hover:text-neutral-300"}/>{item.label}
              {item.href === "/analyzer" && <span className="ml-auto rounded border border-neutral-700 px-1.5 py-0.5 text-[10px] font-medium text-neutral-300">PDF</span>}
            </Link>;
          })}</div>
        </section>)}
      </nav>

      <div className="mx-1 mb-3 rounded-lg border border-neutral-800 bg-neutral-900/70 p-3.5">
        <p className="text-[11px] font-medium text-neutral-200">TenderLens workspace</p>
        <p className="mt-1.5 text-[11px] leading-4 text-neutral-500">Tender reviews, qualification evidence, and bid documents.</p>
      </div>
      <div className="flex min-h-[58px] items-center gap-2 border-t border-neutral-800 px-1 py-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-neutral-700 bg-neutral-900 text-[11px] font-semibold text-neutral-200">TL</span>
        <AuthControls/>
        <Link href="/settings" onClick={() => setMobileOpen(false)} aria-label="Account settings" title="Account settings" className="rounded-md p-2 text-neutral-500 transition hover:bg-neutral-900 hover:text-white"><Settings2 size={16}/></Link>
      </div>
    </aside>

    {mobileOpen && <button type="button" className="fixed inset-0 z-30 bg-black/70 lg:hidden" aria-label="Close navigation overlay" onClick={() => setMobileOpen(false)}/>}
    <div className="min-h-screen lg:pl-[264px]">
      <header className="sticky top-0 z-20 flex h-[56px] items-center justify-between border-b border-neutral-800 bg-[#090909]/95 px-4 backdrop-blur sm:px-7">
        <div className="flex min-w-0 items-center gap-3">
          <button type="button" className="rounded-md p-2 text-neutral-400 transition hover:bg-neutral-900 hover:text-white lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation" aria-expanded={mobileOpen} aria-controls="primary-navigation"><Menu size={18}/></button>
          <div className="flex min-w-0 items-center gap-2 text-[11px] text-neutral-500"><span className="hidden sm:inline">Workspace</span><span className="hidden text-neutral-700 sm:inline">/</span><span className="truncate text-neutral-200">{activePage?.label ?? "Dashboard"}</span></div>
        </div>
        <Link href="/settings" onClick={() => setMobileOpen(false)} aria-label="Account settings" title="Account settings" className="rounded-md p-2 text-neutral-400 transition hover:bg-neutral-900 hover:text-white"><Settings2 size={17}/></Link>
      </header>
      <main className="mx-auto max-w-[1560px] px-4 py-6 sm:px-7 sm:py-7 xl:px-9">{children}</main>
    </div>
  </div>;
}
