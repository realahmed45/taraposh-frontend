"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input, Notice } from "@/components/ui/Field";
import { Card, Confirm, Row } from "@/components/admin/ui";
import { call } from "@/lib/client";
import { useAction } from "@/lib/admin/hooks";
import { rememberCsrf, useAdmin } from "@/lib/admin/session";

export function AccountSection() {
  const me = useAdmin();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [local, setLocal] = useState<Record<string, string>>({});
  const [confirmOut, setConfirmOut] = useState(false);
  const pw = useAction();
  const out = useAction();

  async function changePassword() {
    const errs: Record<string, string> = {};
    if (!current) errs.current = "Enter your current password.";
    if (next.length < 12) errs.next = "Use at least 12 characters.";
    else if (next === current) errs.next = "Choose a password you haven't been using.";
    if (again !== next) errs.again = "The two new passwords don't match.";
    setLocal(errs);
    if (Object.keys(errs).length) return;
    const r = await pw.run("pw", () => call("/admin/auth/password", { method: "POST", body: { current, next } }));
    if (r !== undefined) {
      // The API ends every session after a password change.
      rememberCsrf("");
      window.location.href = "/admin/login?changed=1";
    }
  }

  async function signOutEverywhere() {
    const r = await out.run("out", () => call("/admin/auth/logout-all", { method: "POST" }));
    if (r !== undefined) {
      rememberCsrf("");
      window.location.href = "/admin/login";
    }
  }

  const err = (k: string) => local[k] ?? pw.fields[k];

  return (
    <div className="space-y-5">
      <Card title="Your account">
        <Row label="Name">{me.name}</Row>
        <Row label="Email">{me.email}</Row>
        <Row label="Role">{me.role === "owner" ? "Owner" : "Staff"}</Row>
      </Card>

      <Card title="Change password">
        <form
          className="max-w-md space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void changePassword();
          }}
        >
          <Input label="Current password" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} error={err("current")} />
          <Input label="New password" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} hint="At least 12 characters. A few unrelated words work well." error={err("next")} />
          <Input label="New password again" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} error={err("again")} />
          {pw.error && Object.keys(pw.fields).length === 0 && <Notice tone="error">{pw.error}</Notice>}
          <p className="text-sm text-ink-muted">You will be signed out on every device and asked to sign in with the new password.</p>
          <Button type="submit" loading={pw.busy === "pw"} loadingText="Changing…">
            Change password
          </Button>
        </form>
      </Card>

      <Card title="Sign out everywhere">
        <p className="text-ink-muted">Lost a phone, or used a computer that isn&apos;t yours? This signs your account out on every device, including this one.</p>
        <Button variant="danger" className="mt-4" onClick={() => { out.clear(); setConfirmOut(true); }}>
          Sign out everywhere
        </Button>
      </Card>

      <Confirm open={confirmOut} onClose={() => setConfirmOut(false)} onConfirm={() => void signOutEverywhere()} title="Sign out on every device?" confirmLabel="Sign out everywhere" loading={out.busy === "out"} error={out.error}>
        <p>You will need your password and your authenticator code to sign in again.</p>
      </Confirm>
    </div>
  );
}
