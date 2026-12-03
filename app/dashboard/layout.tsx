"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Logo } from "@/components/Header";

const NAV = [
  { href: "#overview", label: "Overview", icon: <path d="M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 4v3h6V4z" /> },
  { href: "#collection", label: "Collection Days", icon: <path d="M7 3v3M17 3v3M4 8h16M5 5h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V6a1 1 0 011-1zM9 14l2 2 4-4" /> },
  { href: "#declines", label: "Why people said no", icon: <path d="M12 21a9 9 0 110-18 9 9 0 010 18zM8 15s1.5-2 4-2 4 2 4 2M9 9h.01M15 9h.01" /> },
  { href: "#pledges", label: "Pledges", icon: <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" /> },
  { href: "#prices", label: "Price table", icon: <path d="M20 12l-8 8-9-9V3h8zM7.5 7.5h.01" /> },
];

// Admin layout for AppCyclers staff: sidebar on desktop, top bar with menu on phones.
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const signOut = async () => {
    await fetch("/api/staff/login", { method: "DELETE" });
    router.replace("/staff/login");
  };
  const nav = (
    <nav className="space-y-1">
      {NAV.map((n) => (
        <a key={n.href} href={n.href} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-white/80 hover:bg-white/10 hover:text-white">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            {n.icon}
          </svg>
          {n.label}
        </a>
      ))}
    </nav>
  );
  return (
    <div className="min-h-screen bg-paper lg:pl-64">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col bg-brand-800 p-4 lg:flex">
        <Link href="/" className="px-2 py-2">
          <Logo light small />
        </Link>
        <p className="mt-6 px-3 text-xs font-semibold uppercase tracking-wider text-white/45">AppCyclers team</p>
        <div className="mt-2 flex-1">{nav}</div>
        <Link href="/check" className="btn-sun min-h-[44px] text-[13px]">New price check</Link>
        <p className="mt-4 px-2 text-xs text-white/45">Live data from the web app, phone line and agents.</p>
      </aside>

      <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-black/5 bg-white px-4 sm:px-6">
        <div className="flex items-center gap-3">
          <button className="grid h-10 w-10 place-items-center rounded-lg ring-1 ring-black/10 lg:hidden" onClick={() => setOpen((o) => !o)} aria-label="Menu" aria-expanded={open}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
          <div>
            <p className="text-sm font-semibold">FairCycle dashboard</p>
            <p className="hidden text-xs text-ink/70 sm:block">AppCyclers Ghana Limited, Tamale</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="hidden items-center gap-2 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-800 sm:flex">
            <span className="h-2 w-2 animate-pulse rounded-full bg-brand-600" aria-hidden />
            Live
          </span>
          <span className="grid h-9 w-9 place-items-center rounded-full bg-sun-400 text-sm font-semibold text-ink" aria-label="Signed in as AppCyclers staff">
            AC
          </span>
          <button onClick={signOut} className="rounded px-3 py-2 text-sm font-semibold text-ink/70 ring-1 ring-[#e0e0e0] hover:bg-paper hover:text-ink">
            Sign out
          </button>
        </div>
      </header>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} aria-label="Close menu" />
          <div className="rise absolute inset-y-0 left-0 w-72 bg-brand-800 p-4">
            <Logo light small />
            <div className="mt-6">{nav}</div>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}
