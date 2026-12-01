"use client";
import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n";
import LanguageSwitcher from "./LanguageSwitcher";

export function Logo({ light = false, small = false }: { light?: boolean; small?: boolean }) {
  return (
    <span className="flex items-center gap-2">
      <svg width={small ? 32 : 42} height={small ? 32 : 42} viewBox="0 0 36 36" aria-hidden>
        <rect width="36" height="36" rx="8" fill={light ? "#FFFFFF" : "#00553A"} />
        <path
          d="M11 21.5c2.4 3.6 7.6 4.9 11.6 2.6M25 14.5c-2.4-3.6-7.6-4.9-11.6-2.6"
          stroke={light ? "#00553A" : "#FFFFFF"}
          strokeWidth="2.8"
          fill="none"
          strokeLinecap="round"
        />
        <path d="M22.4 22.2l.4 2.1-2.1.4M13.6 13.8l-.4-2.1 2.1-.4" stroke={light ? "#00553A" : "#FFFFFF"} strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="18" cy="18" r="2.6" fill="#A4CE4E" />
      </svg>
      <span className="flex flex-col leading-none">
        <span className={`font-display font-extrabold tracking-tight ${small ? "text-lg" : "text-[22px]"} ${light ? "text-white" : "text-ink"}`}>
          Fair<span className={light ? "text-sun-400" : "text-brand-800"}>Cycle</span>
        </span>
        {!small && <span className={`mt-1 text-[10px] font-semibold uppercase tracking-[0.14em] ${light ? "text-white/60" : "text-ink/70"}`}>by AppCyclers</span>}
      </span>
    </span>
  );
}

// Public website header, laid out like AYAT: white bar, logo left, uppercase menu, lime "Get started" button right.
export default function Header() {
  const { t } = useI18n();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const links = [
    { href: "/", label: t("nav.home") },
    { href: "/#how", label: t("nav.how") },
    { href: "/check", label: t("nav.check") },
    { href: "/call", label: t("nav.call") },
  ];
  return (
    <header className="sticky top-0 z-40 bg-white shadow-[0_1px_0_rgba(0,0,0,0.06)]">
      <div className="flex h-[76px] items-center justify-between gap-4 px-[5%] lg:h-[96px]">
        <Link href="/">
          <Logo />
        </Link>
        <nav className="hidden items-center gap-8 lg:flex">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={`text-[15px] font-medium uppercase transition-colors hover:text-sun-500 ${path === l.href ? "text-sun-600" : "text-ink"}`}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3 sm:gap-4">
          <LanguageSwitcher />
          <Link href="/points" className="hidden text-[15px] font-semibold uppercase text-ink hover:text-sun-500 sm:block">
            {t("nav.points")}
          </Link>
          <Link href="/check" className="hidden rounded bg-sun-400 px-5 py-2.5 text-[15px] font-semibold uppercase text-ink transition-colors hover:bg-sun-300 sm:inline-block">
            {t("nav.start")}
          </Link>
          <button className="grid h-11 w-11 place-items-center rounded lg:hidden" onClick={() => setOpen((o) => !o)} aria-label="Menu" aria-expanded={open}>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
              {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
            </svg>
          </button>
        </div>
      </div>
      {open && (
        <nav className="absolute inset-x-0 top-full bg-white shadow-[0_4px_6px_rgba(0,0,0,0.1)] lg:hidden">
          <div className="flex flex-col gap-1 px-5 py-4">
            {links.map((l) => (
              <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="py-2 text-[15px] font-medium uppercase text-ink hover:text-sun-500">
                {l.label}
              </Link>
            ))}
          </div>
          <div className="flex flex-col gap-3 border-t border-[#f0f0f0] px-5 py-4">
            <Link href="/points" onClick={() => setOpen(false)} className="py-2 text-center text-[15px] font-semibold uppercase text-ink">
              {t("nav.points")}
            </Link>
            <Link href="/check" onClick={() => setOpen(false)} className="rounded bg-sun-400 py-2.5 text-center text-[15px] font-semibold uppercase text-ink hover:bg-sun-300">
              {t("nav.start")}
            </Link>
          </div>
        </nav>
      )}
    </header>
  );
}
