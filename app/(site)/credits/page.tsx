import Image from "next/image";
import credits from "@/public/img/devices/credits.json";

export const metadata = { title: "Photo credits · FairCycle" };

// The device photos come from Wikimedia Commons under free licences that ask for the author to be credited.
export default function CreditsPage() {
  return (
    <main className="mx-auto max-w-site px-[5%] py-12 sm:py-16">
      <h1 className="text-3xl font-bold">Photo credits</h1>
      <p className="mt-3 max-w-2xl text-[#555]">
        Device photos are from Wikimedia Commons and are used under the licences below. They have been cropped and placed on a white background.
      </p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {credits.map((c) => (
          <li key={c.file} className="flex gap-4 rounded-lg bg-white p-4 ring-1 ring-[#e0e0e0]">
            <Image src={c.file} alt="" width={80} height={80} className="h-20 w-20 shrink-0 rounded object-contain" />
            <div className="min-w-0 text-sm">
              <a href={c.source} className="block truncate font-semibold text-brand-800 hover:underline" target="_blank" rel="noreferrer">
                {c.title}
              </a>
              <p className="mt-1 text-[#555]">By {c.author}</p>
              <p className="text-[#666]">{c.license}</p>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
