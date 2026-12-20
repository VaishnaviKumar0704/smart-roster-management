"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const navigation = [
  { href: "/", label: "Overview", icon: "◫" },
  { href: "/employees", label: "Employees", icon: "◉" },
  { href: "/brands", label: "Brands & processes", icon: "◇" },
  { href: "/assignments", label: "Assignments", icon: "⇄" },
  { href: "/calendar", label: "Calendar & leave", icon: "▦" },
  { href: "/rules", label: "Rules", icon: "⌁" },
  { href: "/roster", label: "Roster", icon: "▤" },
  { href: "/changes", label: "Changes", icon: "↻" },
  { href: "/validation", label: "Validation", icon: "✓" },
];

export function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const current = navigation.find((item) => item.href === pathname);

  return (
    <div className="min-h-screen lg:flex">
      <aside className="bg-[#142c35] text-white lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-[248px] lg:flex-col">
        <div className="flex items-center gap-3 px-5 py-5 lg:px-6 lg:py-7">
          <div className="grid size-10 place-items-center rounded-xl bg-[#b9e6d2] text-lg font-black text-[#193e3b]">R</div>
          <div>
            <div className="text-[15px] font-semibold tracking-wide">Rosterly</div>
            <div className="mt-0.5 text-[11px] text-white/55">TEAM OPERATIONS</div>
          </div>
        </div>
        <div className="hidden px-6 pb-2 pt-5 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/35 lg:block">Workspace</div>
        <nav aria-label="Main navigation" className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:px-3">
          {navigation.map((item) => {
            const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] transition-colors lg:w-full ${active ? "bg-white/10 font-medium text-white" : "text-white/65 hover:bg-white/5 hover:text-white"}`}
              >
                <span className={`grid size-7 place-items-center rounded-lg text-base ${active ? "bg-[#b9e6d2] text-[#193e3b]" : "text-white/60"}`} aria-hidden="true">{item.icon}</span>
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto hidden p-5 lg:block">
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-white/85"><span className="size-2 rounded-full bg-[#8dd7b1]" />Team workspace</div>
            <p className="mb-0 mt-2 text-[11px] leading-5 text-white/45">Keep people, coverage, and time off in sync.</p>
          </div>
        </div>
      </aside>

      <div className="min-w-0 flex-1 lg:pl-[248px]">
        <header className="sticky top-0 z-10 flex h-[58px] items-center justify-between border-b border-[#e6e8ec] bg-white/90 px-4 backdrop-blur sm:px-7 lg:px-10">
          <div className="text-xs text-[#7b8790]">Workspace <span className="px-1.5 text-[#c0c6cb]">/</span> <span className="font-medium text-[#34434d]">{current?.label ?? "Team operations"}</span></div>
          <div className="flex items-center gap-2 text-xs text-[#78858e]"><span className="grid size-7 place-items-center rounded-full bg-[#e8f4ee] font-semibold text-[#39725b]">TO</span><span className="hidden sm:inline">Team admin</span></div>
        </header>
        <main className="mx-auto w-full max-w-[1400px] px-4 py-6 sm:px-7 sm:py-8 lg:px-10 lg:py-9">{children}</main>
      </div>
    </div>
  );
}
