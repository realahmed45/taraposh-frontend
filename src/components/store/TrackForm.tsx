"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input, Notice } from "@/components/ui/Field";
import { call, errorMessage } from "@/lib/client";
import { normalizePkMobile } from "@/lib/format";
import type { PublicOrder } from "@/lib/types";
import { Unfinished } from "./Constellation";
import { DeliverTo, OrderHeader, OrderItems } from "./OrderView";

export function TrackForm() {
  const [number, setNumber] = useState("");
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<{ number?: string; phone?: string }>({});
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState<PublicOrder | null>(null);

  if (order) {
    return (
      <div className="container-page max-w-3xl space-y-4 pb-10 pt-6 lg:pt-10">
        <OrderHeader o={order} />
        <OrderItems o={order} />
        <DeliverTo o={order} />
        <p className="text-sm text-ink-muted">For your privacy, part of the address and number is hidden here. To confirm, change or cancel, use the link in the message we sent you.</p>
        <Button variant="secondary" onClick={() => setOrder(null)}>
          Track another order
        </Button>
      </div>
    );
  }

  return (
    <div className="container-page max-w-md pb-10 pt-10 lg:pt-16">
      <Unfinished className="h-16 w-36" />
      <h1 className="mt-4 text-[34px] lg:text-5xl">Track my order</h1>
      <p className="mt-2 text-ink-muted">Enter the order number from your message and the mobile number you ordered with.</p>
      <form
        className="mt-6 space-y-4"
        noValidate
        onSubmit={async (e) => {
          e.preventDefault();
          const next: typeof errors = {};
          if (!/^(DS)?-?[A-Z0-9]{6}$/i.test(number.trim().replace(/\s/g, ""))) next.number = "Order numbers look like DS-7K4M2Q.";
          if (!normalizePkMobile(phone)) next.phone = "Enter a Pakistani mobile number, like 0300 1234567.";
          setErrors(next);
          setErr(null);
          if (next.number || next.phone) return;
          setBusy(true);
          try {
            setOrder(await call<PublicOrder>("/track", { body: { orderNumber: number.trim(), phone: phone.trim() } }));
          } catch (e2) {
            setErr(errorMessage(e2));
          } finally {
            setBusy(false);
          }
        }}
      >
        {err && <Notice tone="error" title={err} />}
        <Input label="Order number" placeholder="DS-7K4M2Q" autoCapitalize="characters" autoComplete="off" value={number} onChange={(e) => setNumber(e.target.value)} error={errors.number} />
        <Input label="Mobile number" type="tel" inputMode="tel" autoComplete="tel" placeholder="0300 1234567" value={phone} onChange={(e) => setPhone(e.target.value)} error={errors.phone} />
        <Button type="submit" full size="lg" loading={busy} loadingText="Looking…">
          Find my order
        </Button>
      </form>
    </div>
  );
}
