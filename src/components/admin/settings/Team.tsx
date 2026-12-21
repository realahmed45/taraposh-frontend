"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input, Notice } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { Badge, Card, Confirm, Empty, ListState } from "@/components/admin/ui";
import { call } from "@/lib/client";
import { pkDate } from "@/lib/format";
import { useAction, useLoad } from "@/lib/admin/hooks";
import { useAdmin } from "@/lib/admin/session";

interface TeamUser {
  id: string;
  email: string;
  name: string;
  role: "owner" | "staff";
  totpEnabled: boolean;
  lastLoginAt?: string;
  disabled: boolean;
}

export function TeamSection() {
  const me = useAdmin();
  if (me.role !== "owner") {
    return (
      <Card title="Team">
        <p className="text-ink-muted">Only the owner can add or remove team members. Ask them if someone needs access.</p>
      </Card>
    );
  }
  return <TeamOwner meId={me.id} />;
}

function TeamOwner({ meId }: { meId: string }) {
  const toast = useToast();
  const { data, loading, error, reload } = useLoad<{ users: TeamUser[] }>("/admin/team");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [local, setLocal] = useState<Record<string, string>>({});
  const [target, setTarget] = useState<TeamUser | null>(null);
  const add = useAction();
  const toggle = useAction();
  const users = data?.users ?? [];

  async function addStaff() {
    const errs: Record<string, string> = {};
    if (form.name.trim().length < 2) errs.name = "Enter their name.";
    if (!/^\S+@\S+\.\S+$/.test(form.email.trim())) errs.email = "Enter their email.";
    if (form.password.length < 12) errs.password = "Use at least 12 characters.";
    setLocal(errs);
    if (Object.keys(errs).length) return;
    const r = await add.run("add", () => call("/admin/team", { method: "POST", body: { name: form.name.trim(), email: form.email.trim(), password: form.password } }));
    if (r !== undefined) {
      toast(`${form.name.trim()} can now sign in`);
      setForm({ name: "", email: "", password: "" });
      reload();
    }
  }

  async function setDisabled(u: TeamUser, disabled: boolean) {
    const r = await toggle.run(`d:${u.id}`, () => call(`/admin/team/${u.id}`, { method: "PUT", body: { disabled } }));
    if (r !== undefined) {
      toast(disabled ? `${u.name} can no longer sign in` : `${u.name} can sign in again`);
      setTarget(null);
      reload();
    } else if (!disabled) toast("That didn't save. Please try again.", "error");
  }

  const err = (k: string) => local[k] ?? add.fields[k];

  return (
    <div className="space-y-5">
      <Card title="Team">
        <ListState loading={loading} error={error} onRetry={reload} hasData={!!data} isEmpty={users.length === 0} empty={<Empty>Everyone who can sign in to the admin will be listed here.</Empty>}>
          <ul className="divide-y divide-line">
            {users.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                <div className="min-w-0">
                  <p className="font-semibold">
                    {u.name} <Badge tone={u.role === "owner" ? "night" : "neutral"} className="ml-1">{u.role === "owner" ? "Owner" : "Staff"}</Badge>
                    {u.disabled && <Badge tone="error" className="ml-1">Turned off</Badge>}
                    {!u.totpEnabled && !u.disabled && <Badge tone="warning" className="ml-1">Two-factor not set up yet</Badge>}
                  </p>
                  <p className="break-all text-sm text-ink-muted">
                    {u.email} · {u.lastLoginAt ? `Last signed in ${pkDate(u.lastLoginAt, true)}` : "Has not signed in yet"}
                  </p>
                </div>
                {u.role === "staff" && u.id !== meId && (
                  u.disabled ? (
                    <Button variant="secondary" loading={toggle.busy === `d:${u.id}`} onClick={() => void setDisabled(u, false)}>
                      Let them sign in again
                    </Button>
                  ) : (
                    <Button variant="danger" onClick={() => { toggle.clear(); setTarget(u); }}>
                      Turn off access
                    </Button>
                  )
                )}
              </li>
            ))}
          </ul>
        </ListState>
      </Card>

      <Card title="Add a team member">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void addStaff();
          }}
        >
          <p className="mb-4 text-sm text-ink-muted">Staff can run orders, stock and products. They set up two-factor the first time they sign in. Only you can manage the team, backups and customer exports.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Name" value={form.name} maxLength={60} autoComplete="off" onChange={(e) => setForm({ ...form, name: e.target.value })} error={err("name")} />
            <Input label="Email" type="email" value={form.email} autoComplete="off" onChange={(e) => setForm({ ...form, email: e.target.value })} error={err("email")} />
            <Input label="First password" type="text" value={form.password} maxLength={200} autoComplete="off" onChange={(e) => setForm({ ...form, password: e.target.value })} hint="At least 12 characters. Share it with them privately and ask them to change it." error={err("password")} />
          </div>
          {add.error && Object.keys(add.fields).length === 0 && <Notice tone="error" className="mt-4">{add.error}</Notice>}
          <Button type="submit" className="mt-5" loading={add.busy === "add"} loadingText="Adding…">
            Add team member
          </Button>
        </form>
      </Card>

      <Confirm open={!!target} onClose={() => setTarget(null)} onConfirm={() => target && void setDisabled(target, true)} title="Turn off this person's access?" confirmLabel="Turn off access" loading={!!toggle.busy} error={toggle.error}>
        <p>{target?.name} will be signed out everywhere and will not be able to sign in. You can turn their access back on later.</p>
      </Confirm>
    </div>
  );
}
