"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Logo } from "@/components/Header";

// Staff sign-in, styled like AYAT's login page: white page, logo top left, centred card, lime button.
export default function StaffLoginPage() {
  return (
    <Suspense>
      <StaffLogin />
    </Suspense>
  );
}

function StaffLogin() {
  const router = useRouter();
  const params = useSearchParams();
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/staff/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) });
    setBusy(false);
    if (!res.ok) {
      const { error } = await res.json().catch(() => ({ error: "Could not sign in" }));
      setError(error || "Could not sign in");
      return;
    }
    const { role } = (await res.json()) as { role: "staff" | "reviewer" };
    const next = params.get("next");
    const home = role === "reviewer" ? "/review" : "/dashboard";
    router.replace(next && (next.startsWith("/review") || (role === "staff" && next.startsWith("/dashboard"))) ? next : home);
    router.refresh();
  };

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <div className="p-5">
        <Link href="/">
          <Logo />
        </Link>
      </div>
      <div className="flex flex-1 items-center justify-center p-5">
        <form onSubmit={submit} className="w-full max-w-[400px] rounded-lg bg-white px-5 py-8 sm:p-10 sm:shadow-[0_4px_15px_rgba(0,0,0,0.05)]">
          <h1 className="text-center text-2xl font-bold text-black sm:text-[28px]">{params.get("next")?.startsWith("/review") ? "Translators" : "AppCyclers staff"}</h1>
          <p className="mb-8 mt-2 text-center text-sm text-[#666] sm:mb-10">{params.get("next")?.startsWith("/review") ? "Sign in to check FairCycle translations" : "Sign in to the FairCycle dashboard"}</p>
          <label htmlFor="pw" className="mb-1.5 block text-sm font-medium text-[#555]">
            Password
          </label>
          <div className="relative">
            <input
              id="pw"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              autoFocus
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded border border-[#e0e0e0] bg-[#f9f9f9] px-4 py-3 pr-16 text-base text-[#333] focus:border-sun-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-sun-400/40"
            />
            <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 px-2 py-1 text-xs font-semibold uppercase text-[#6b6b6b] hover:text-[#555]">
              {show ? "Hide" : "Show"}
            </button>
          </div>
          {error && (
            <p className="mt-3 rounded bg-clay-50 px-3 py-2 text-sm text-clay-600" role="alert">
              {error}
            </p>
          )}
          <button disabled={busy} className="mt-6 w-full rounded bg-sun-400 py-3 text-base font-semibold text-ink transition-colors hover:bg-sun-500 disabled:opacity-60">
            {busy ? "Signing in…" : "Sign in"}
          </button>
          <p className="mt-6 text-center text-sm text-[#666]">
            Not staff?
            <Link href="/" className="ml-1 font-semibold text-sun-600 hover:underline">
              Back to FairCycle
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
