"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n";
import Header from "./Header";
import Footer from "./Footer";

const icons: Record<string, JSX.Element> = {
  home: <path d="M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z" />,
  check: <path d="M11 4a7 7 0 105.3 11.6L21 20M8 11h6M11 8v6" />,
  points: <path d="M12 3l2.6 5.5 6 .8-4.4 4.2 1.1 6L12 16.6 6.7 19.5l1.1-6L3.4 9.3l6-.8z" />,
};

// Frame for the customer screens: same header and footer as the website, plus a bottom tab bar on phones.
export default function AppShell({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const path = usePathname();
  const tabs = [
    { href: "/", key: "home", label: t("tab.home") },
    { href: "/check", key: "check", label: t("tab.check") },
    { href: "/points", key: "points", label: t("tab.points") },
  ];
  return (
    <div className="flex min-h-screen flex-col bg-paper">
      <Header />
      <main className="container-x flex-1 pb-28 pt-6 sm:pt-10 md:pb-16">{children}</main>
      <div className="hidden md:block">
        <Footer />
      </div>
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-[#e0e0e0] bg-white pb-[env(safe-area-inset-bottom)] md:hidden" aria-label="Main">
        <div className="grid grid-cols-3">
          {tabs.map((tb) => {
            const active = tb.href === "/" ? path === "/" : path.startsWith(tb.href);
            return (
              <Link key={tb.href} href={tb.href} className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold ${active ? "text-brand-800" : "text-ink/70"}`}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill={active && tb.key === "points" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  {icons[tb.key]}
                </svg>
                {tb.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
