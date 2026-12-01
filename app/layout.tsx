import type { Metadata, Viewport } from "next";
import "@fontsource/montserrat/400.css";
import "@fontsource/montserrat/500.css";
import "@fontsource/montserrat/600.css";
import "@fontsource/montserrat/700.css";
import "./globals.css";
import { I18nProvider } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "FairCycle by AppCyclers: fair prices for old electronics",
  description: "Check the fair price of your old phone, laptop or TV, see why, and hand it over near you in Tamale.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#00553A" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <I18nProvider>{children}</I18nProvider>
      </body>
    </html>
  );
}
