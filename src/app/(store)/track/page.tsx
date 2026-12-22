import type { Metadata } from "next";
import { TrackForm } from "@/components/store/TrackForm";

export const metadata: Metadata = { title: "Track my order", description: "See where your Das Sitare order is, using your order number and mobile number.", alternates: { canonical: "/track" } };

export default function Page() {
  return <TrackForm />;
}
