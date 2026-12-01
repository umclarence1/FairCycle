import PhoneSimulator from "@/components/call/PhoneSimulator";

export const metadata = { title: "AppCyclers phone line · FairCycle" };

// The phone line for people who do not read or do not use smartphones, shown as a phone on screen.
// Real calls (Twilio) run the very same call engine.
export default function CallPage() {
  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-2xl font-bold sm:text-3xl">Try the AppCyclers phone line</h1>
      <p className="mt-2 max-w-3xl text-ink/70">
        For people who do not read or do not have a smartphone. Callers choose Dagbani, Gurune, Kusaal, Twi or English, press keys to describe
        their device, hear a fair price explained, and book a hand-over. The booking appears on the AppCyclers dashboard as a phone-line pledge.
      </p>
      <div className="mt-8">
        <PhoneSimulator />
      </div>
    </div>
  );
}
