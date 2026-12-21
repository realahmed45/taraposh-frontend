"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Notice } from "@/components/ui/Field";
import { call, errorMessage } from "@/lib/client";

export function Unsubscribe() {
  const token = useSearchParams().get("t") ?? "";
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="container-page max-w-md pb-10 pt-12">
      <h1 className="text-[34px]">Stop offers and news</h1>
      <p className="mt-2 text-ink-muted">You&apos;ll still get messages about your own orders, such as confirmation and tracking.</p>
      <div className="mt-6">
        {state === "done" ? (
          <Notice tone="success" title="Done. We won't send you offers or news." />
        ) : (
          <>
            {err && <Notice tone="error" title={err} className="mb-3" />}
            <Button
              loading={state === "busy"}
              disabled={!token}
              onClick={async () => {
                setState("busy");
                setErr(null);
                try {
                  await call("/unsubscribe", { body: { token } });
                  setState("done");
                } catch (e) {
                  setErr(errorMessage(e));
                  setState("idle");
                }
              }}
            >
              Unsubscribe me
            </Button>
            {!token && <p className="mt-3 text-sm text-error">This link is missing its code. Use the unsubscribe link from our message.</p>}
          </>
        )}
      </div>
    </div>
  );
}
