import type { Metadata } from "next";
import { Checkout } from "@/components/store/Checkout";
import { apiGet } from "@/lib/api";
import type { City, Site } from "@/lib/types";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default async function Page() {
  const [{ data: cities }, { data: site }] = await Promise.all([apiGet<{ cities: City[] }>("/cities", { revalidate: 120, tags: ["cities"] }), apiGet<Site>("/site", { revalidate: 60, tags: ["site"] })]);
  return <Checkout cities={cities?.cities ?? []} site={site} />;
}
