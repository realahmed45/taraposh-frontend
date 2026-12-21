import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Outbox } from "./Outbox";

export const metadata: Metadata = {
  title: "Dev outbox",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

/** Development only: every mocked email and message. This page does not exist in production. */
export default function DevOutboxPage() {
  if (process.env.NODE_ENV === "production") notFound();
  const backend = (process.env.BACKEND_URL ?? "http://localhost:4000").replace(/\/$/, "");
  return <Outbox backend={backend} />;
}
