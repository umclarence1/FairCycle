import Image from "next/image";

// Hero picture: real photos of the kinds of devices people hand over (Wikimedia Commons, credited on /credits).
const HERO = [
  { src: "/img/devices/phone.jpg", alt: "An old smartphone" },
  { src: "/img/devices/laptop.jpg", alt: "A laptop" },
  { src: "/img/devices/tv.jpg", alt: "A computer monitor" },
  { src: "/img/devices/appliance.jpg", alt: "A radio cassette player" },
];

export function HeroVisual() {
  return (
    <div className="mx-auto grid w-full max-w-[460px] grid-cols-2 gap-3 sm:gap-4">
      {HERO.map((p, i) => (
        <div key={p.src} className={`overflow-hidden rounded-lg bg-white p-3 shadow-[0_10px_30px_rgba(0,0,0,0.25)] sm:p-4 ${i % 2 ? "translate-y-6" : ""}`}>
          <Image src={p.src} alt={p.alt} width={300} height={300} priority={i < 2} className="aspect-square w-full object-contain" />
        </div>
      ))}
    </div>
  );
}
