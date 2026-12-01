"use client";
import Link from "next/link";
import { useI18n } from "@/lib/i18n";
import { Logo } from "./Header";

// Footer laid out like AYAT: black background, logo, three link columns, divider, copyright and legal links.
// Staff sign in sits quietly in the bottom bar; customers never see the dashboard itself.
export default function Footer() {
  const { t } = useI18n();
  const cols = [
    { title: t("footer.links"), items: [[t("nav.home"), "/"], [t("nav.check"), "/check"], [t("nav.points"), "/points"], [t("nav.call"), "/call"], [t("nav.how"), "/#how"]] },
    { title: t("footer.resources"), items: [["AppCyclers", "https://www.appcyclers.com"], ["AYAT", "https://www.ayat.africa"], [t("join.btn"), "mailto:hello@appcyclers.com?subject=FairCycle%20partner%20agent"]] },
  ];
  return (
    <footer className="bg-black px-[5%] pb-5 pt-12 text-white">
      <div className="mx-auto max-w-site">
        <div className="grid gap-10 md:grid-cols-[1.6fr_1fr_1fr]">
          <div>
            <Logo light />
            <p className="mt-5 max-w-xs text-sm leading-relaxed text-white/60">{t("footer.about")}</p>
            <p className="mt-3 text-sm text-white/60">{t("footer.contact")}</p>
          </div>
          {cols.map((c) => (
            <div key={c.title}>
              <h3 className="mb-6 text-[17px] font-normal text-[#ccc]">{c.title}</h3>
              <ul className="space-y-4">
                {c.items.map(([label, href]) => (
                  <li key={label}>
                    <Link href={href} className="text-sm uppercase text-white transition-colors hover:text-sun-400">{label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mb-6 mt-12 h-px bg-[#333]" />
        <div className="flex flex-col gap-4 text-[13px] text-[#b3b3b3] sm:flex-row sm:items-center sm:justify-between">

        </div>
      </div>
    </footer>
  );
}
