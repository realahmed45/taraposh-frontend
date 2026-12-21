"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import type { FormEvent } from "react";
import { Wordmark } from "@/components/Logo";
import { Button } from "@/components/ui/Button";
import { Input, Notice } from "@/components/ui/Field";
import { ApiError, call, errorMessage } from "@/lib/client";
import { safePath } from "@/lib/format";
import { rememberCsrf } from "@/lib/admin/session";

type Step = "password" | "setup" | "codes" | "totp";

interface Setup {
  secret: string;
  uri: string;
  qr: string;
}

function LoginFlow() {
  const params = useSearchParams();
  const next = safePath(params.get("next"), "/admin");
  const dest = next.startsWith("/admin") && !next.startsWith("/admin/login") ? next : "/admin";
  const changed = params.get("changed") === "1";

  const [step, setStep] = useState<Step>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [setup, setSetup] = useState<Setup | null>(null);
  const [recovery, setRecovery] = useState<string[]>([]);
  const [signedIn, setSignedIn] = useState(false);
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  function fail(e: unknown) {
    setFields(e instanceof ApiError ? e.fields : {});
    setError(errorMessage(e));
    // A timed-out sign-in has to start again from the password.
    if (e instanceof ApiError && e.status === 401 && step !== "password") {
      setStep("password");
      setCode("");
    }
  }

  async function submitPassword(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const r = await call<{ next: "totp_setup" | "totp" }>("/admin/auth/login", { body: { email: email.trim(), password } });
      setPassword("");
      if (r.next === "totp_setup") {
        setSetup(await call<Setup>("/admin/auth/totp/setup", { method: "POST" }));
        setStep("setup");
      } else setStep("totp");
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  async function confirmSetup(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const r = await call<{ recoveryCodes: string[]; signedIn: boolean; csrfToken?: string }>("/admin/auth/totp/setup/confirm", { body: { code: code.replace(/\s/g, "") } });
      if (r.csrfToken) rememberCsrf(r.csrfToken);
      setRecovery(r.recoveryCodes);
      setSignedIn(r.signedIn);
      setCode("");
      setStep("codes");
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  async function submitTotp(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setFields({});
    try {
      const r = await call<{ csrfToken: string }>("/admin/auth/totp", { body: { code: code.trim() } });
      rememberCsrf(r.csrfToken);
      window.location.href = dest;
    } catch (err) {
      fail(err);
      setBusy(false);
    }
  }

  async function copyCodes() {
    try {
      await navigator.clipboard.writeText(recovery.join("\n"));
      setCopied(true);
    } catch {
      setError("We couldn't copy the codes. Please write them down instead.");
    }
  }

  function finish() {
    if (signedIn) window.location.href = dest;
    else {
      setStep("totp");
      setError(null);
    }
  }

  return (
    <div className="w-full max-w-md rounded-lg border border-line bg-white p-6 sm:p-8">
      <div className="mb-6 flex items-center gap-2 text-raat">
        <Wordmark height={20} />
        <span className="rounded-full bg-chaandi px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Admin</span>
      </div>

      {step === "password" && (
        <form onSubmit={submitPassword} className="space-y-4" noValidate>
          <h1 className="text-2xl">Sign in</h1>
          {changed && !error && <Notice tone="success">Password changed. Please sign in again.</Notice>}
          {error && <Notice tone="error">{error}</Notice>}
          <Input label="Email" type="email" name="email" autoComplete="username" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} error={fields.email} />
          <Input label="Password" type="password" name="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} error={fields.password} />
          <Button type="submit" full size="lg" loading={busy} loadingText="Checking…">
            Continue
          </Button>
        </form>
      )}

      {step === "setup" && setup && (
        <form onSubmit={confirmSetup} className="space-y-4" noValidate>
          <h1 className="text-2xl">Set up two-step sign-in</h1>
          <p className="text-[15px] text-ink-muted">Open an authenticator app (Google Authenticator, Microsoft Authenticator or Authy), scan this code, then type the 6 digits it shows.</p>
          <div className="flex justify-center rounded-md border border-line bg-white p-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- QR code is a data URL from the API */}
            <img src={setup.qr} alt="QR code for your authenticator app" width={220} height={220} />
          </div>
          <div>
            <p className="text-sm font-semibold">Can&apos;t scan? Type this key into the app</p>
            <p className="mt-1 select-all break-all rounded-md bg-chaandi px-3 py-2 font-mono text-sm tracking-wider">{setup.secret}</p>
          </div>
          {error && <Notice tone="error">{error}</Notice>}
          <Input label="6-digit code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} error={fields.code} className="tnum tracking-[0.3em]" />
          <Button type="submit" full size="lg" loading={busy} loadingText="Checking…" disabled={code.length !== 6}>
            Turn on two-step sign-in
          </Button>
        </form>
      )}

      {step === "codes" && (
        <div className="space-y-4">
          <h1 className="text-2xl">Save your recovery codes</h1>
          <Notice tone="warning" title="These are shown only once">
            <p>If you lose your phone, one of these codes signs you in instead of the app. Each works one time. Keep them somewhere safe, not on this phone only.</p>
          </Notice>
          <ul className="tnum grid grid-cols-2 gap-2 rounded-md bg-chaandi p-3 font-mono text-sm">
            {recovery.map((c) => (
              <li key={c} className="select-all">
                {c}
              </li>
            ))}
          </ul>
          {error && <Notice tone="error">{error}</Notice>}
          <Button variant="secondary" full onClick={() => void copyCodes()}>
            {copied ? "Copied" : "Copy the codes"}
          </Button>
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px]">
            <input type="checkbox" className="size-5 accent-raat" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
            I have saved these codes
          </label>
          <Button full size="lg" disabled={!saved} onClick={finish}>
            {signedIn ? "Open the admin" : "Continue to sign in"}
          </Button>
        </div>
      )}

      {step === "totp" && (
        <form onSubmit={submitTotp} className="space-y-4" noValidate>
          <h1 className="text-2xl">Enter your code</h1>
          <p className="text-[15px] text-ink-muted">Type the 6 digits from your authenticator app. Lost your phone? Type one of your recovery codes instead.</p>
          {error && <Notice tone="error">{error}</Notice>}
          <Input label="Code" name="code" autoComplete="one-time-code" autoCapitalize="characters" maxLength={12} required value={code} onChange={(e) => setCode(e.target.value)} error={fields.code} className="tnum tracking-[0.2em]" />
          <Button type="submit" full size="lg" loading={busy} loadingText="Signing in…" disabled={code.trim().length < 6}>
            Sign in
          </Button>
          <Button variant="ghost" full onClick={() => { setStep("password"); setCode(""); setError(null); }}>
            Start again
          </Button>
        </form>
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh place-items-center bg-chaandi px-4 py-10">
      <Suspense fallback={<p role="status" className="text-ink-muted">Loading…</p>}>
        <LoginFlow />
      </Suspense>
    </main>
  );
}
