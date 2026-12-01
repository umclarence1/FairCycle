"use client";
import Link from "next/link";
import Image from "next/image";
import { useI18n } from "@/lib/i18n";
import { getCategory, type CategoryId } from "@/lib/prices";
import { HeroVisual } from "@/components/Illustration";

// Home page in the AYAT (ayat.africa) style, kept short: green hero, what we accept, how it works, partner band.

const ACCEPT: CategoryId[] = ["phone", "laptop", "tablet", "tv", "printer", "appliance", "battery", "small"];

// Faint circuit-and-dots pattern over the green hero (AYAT uses a pattern image at 20% opacity).
const PATTERN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120' fill='none' stroke='%23fff' stroke-width='1.2'%3E%3Cpath d='M0 30h40l10 10h30M120 90H80l-10-10H40M30 0v20l10 10M90 120v-20l-10-10'/%3E%3Ccircle cx='50' cy='40' r='3'/%3E%3Ccircle cx='70' cy='80' r='3'/%3E%3Ccircle cx='40' cy='30' r='2'/%3E%3Ccircle cx='80' cy='90' r='2'/%3E%3C/svg%3E\")";

export default function Home() {
  const { t } = useI18n();

  return (
    <div className="w-full overflow-x-hidden">
      {/* HERO */}
      <section className="relative bg-brand-800 text-white">
        <div className="pointer-events-none absolute inset-0 opacity-20" style={{ backgroundImage: PATTERN }} aria-hidden />
        <div className="relative z-10 flex flex-col items-center gap-10 px-[5%] pb-20 pt-14 text-center lg:min-h-[600px] lg:flex-row lg:justify-between lg:px-[10%] lg:py-20 lg:text-left xl:px-[15%]">
          <div className="rise lg:max-w-[50%] lg:flex-1">
            <h1 className="text-[32px] font-bold leading-[1.1] sm:text-[42px] xl:text-[50px]">{t("home.title")}</h1>
            <p className="mt-6 text-base leading-relaxed text-white/90 sm:text-[17px] lg:mt-8">{t("home.subtitle")}</p>
            <div className="mt-8 flex flex-col items-center gap-4 sm:flex-row lg:mt-10 lg:items-center">
              <Link href="/check" className="inline-block rounded bg-sun-400 px-10 py-4 text-base font-semibold uppercase text-ink transition-colors hover:bg-sun-300">
                {t("home.cta")}
              </Link>
              <Link href="/call" className="text-sm font-semibold uppercase text-white/90 underline-offset-4 hover:underline">
                {t("home.call.btn")}
              </Link>
            </div>
            <p className="mt-4 text-sm text-white/70">{t("home.call")}</p>
            <ul className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-white/90 lg:justify-start">
              {[1, 2, 3].map((n) => (
                <li key={n} className="flex items-center gap-2">
                  <span className="grid h-5 w-5 place-items-center rounded-full bg-sun-400 text-ink">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  </span>
                  {t(`home.trust.${n}`)}
                </li>
              ))}
            </ul>
          </div>
          <div className="w-full max-w-[300px] sm:max-w-[420px] lg:flex lg:max-w-none lg:flex-1 lg:justify-end">
            <HeroVisual />
          </div>
        </div>
      </section>

      {/* WHAT WE ACCEPT (AYAT "Featured Products" layout: grey band, centred title, card grid). No prices here:
          a price only means something once the person has said how old the item is and what is wrong with it. */}
      <section className="bg-paper py-10 sm:py-16 lg:py-20">
        <div className="mx-auto max-w-[1400px] px-[5%]">
          <h2 className="text-center text-[30px] font-bold text-[#222] sm:text-[36px] lg:text-[42px]">{t("accept.title")}</h2>
          <p className="mb-10 mt-3 text-center text-base text-[#555] sm:text-lg lg:mb-12">{t("accept.subtitle")}</p>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 lg:gap-6">
            {ACCEPT.map((id) => (
              <Link
                key={id}
                href={`/check?item=${id}`}
                className="group flex flex-col items-center rounded-lg bg-white px-3 pb-5 pt-6 text-center transition duration-300 hover:-translate-y-1 hover:shadow-[0_10px_20px_rgba(0,0,0,0.1)]"
              >
                <Image src={getCategory(id).image} alt="" width={240} height={240} className="aspect-square w-full max-w-[160px] rounded object-contain transition duration-500 group-hover:scale-105" />
                <span className="mt-4 text-[15px] font-semibold text-ink sm:text-base">{t(`cat.${id}`)}</span>
              </Link>
            ))}
          </div>
          <div className="mt-10 text-center">
            <Link href="/check" className="inline-block rounded bg-sun-400 px-10 py-4 font-semibold uppercase text-ink transition-colors hover:bg-sun-300">
              {t("home.cta")}
            </Link>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="how" className="scroll-mt-28 border-t border-[#eee] px-[5%] py-14 sm:py-20">
        <div className="mx-auto max-w-site">
          <h2 className="text-center text-[28px] font-bold text-[#222] sm:text-[36px] lg:text-[42px]">{t("home.how")}</h2>
                    <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:mt-12 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <li key={n} className="rounded-lg border border-[#e0e0e0] bg-white p-6">
                <span className="grid h-11 w-11 place-items-center rounded-full bg-sun-400 text-lg font-bold text-ink">{n}</span>
                <h3 className="mt-5 text-lg font-semibold text-ink">{t(`home.step${n}.title`)}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#555]">{t(`home.step${n}.text`)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* OLIVE JOIN BAND (AYAT "Join the E-Waste Revolution") */}
      <section className="flex w-full items-center justify-center bg-olive px-4 py-12 text-center text-white sm:py-16">
        <div className="mx-auto max-w-[800px] py-4 sm:py-8">
          <h2 className="text-[32px] font-bold leading-tight sm:text-[40px] lg:text-[48px]">{t("join.title")}</h2>
          <p className="mx-auto mb-8 mt-6 max-w-[600px] text-base leading-relaxed sm:text-lg">{t("join.text")}</p>
          <a href="mailto:hello@appcyclers.com?subject=FairCycle%20partner%20agent" className="inline-block rounded bg-sun-300 px-6 py-3 text-sm font-semibold uppercase text-ink transition-colors hover:bg-[#C9E076]">
            {t("join.btn")}
          </a>
        </div>
      </section>
    </div>
  );
}
